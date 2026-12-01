"use client";

import * as React from "react";
import {
  Cpu,
  Globe,
  CheckCircle2,
  XCircle,
  Loader2,
  Shield,
  Download,
  Trash2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import {
  careerStore,
  useCareerSnapshot,
} from "@/lib/client/storage";
import type { AIProviderId, AITaskKey, ProviderStatusInfo } from "@/types/domain";

const TASK_ROUTING_ITEMS: Array<{ key: AITaskKey; label: string; description: string }> = [
  {
    key: "searchStructuring",
    label: "Search & Discovery Structuring",
    description: "Structures web search results into companies, vacancies, and contacts",
  },
  {
    key: "companyAnalysis",
    label: "Company Intelligence Summary",
    description: "Generates company summaries and suitability scores",
  },
  {
    key: "jobAnalysis",
    label: "Job Requirement Extraction",
    description: "Extracts structured skills and requirements from job postings",
  },
  {
    key: "resumeMatching",
    label: "AI Resume Matching",
    description: "Compares uploaded resume against job openings (when AI match is triggered)",
  },
  {
    key: "emailGeneration",
    label: "Outreach & Email Drafting",
    description: "Drafts personalized application emails and LinkedIn messages",
  },
];
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/dialog";

interface ConnectionTestResult {
  ok: boolean;
  latencyMs?: number;
  model?: string;
  error?: string;
}

export default function SettingsPage() {
  const { hydrated, aiSettings, storageBytes } = useCareerSnapshot();
  const [providers, setProviders] = React.useState<ProviderStatusInfo[]>([]);
  const [loadingStatus, setLoadingStatus] = React.useState(true);
  const [testingId, setTestingId] = React.useState<string | null>(null);
  const [testResults, setTestResults] = React.useState<Record<string, ConnectionTestResult>>({});
  const [confirmClearOpen, setConfirmClearOpen] = React.useState(false);

  const loadStatuses = React.useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch("/api/providers/status");
      const json = await res.json();
      if (Array.isArray(json.providers)) {
        setProviders(json.providers);
      }
    } catch {
      toast.error("Could not fetch server provider status.");
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    fetch("/api/providers/status")
      .then((r) => r.json())
      .then((json) => {
        if (active && Array.isArray(json.providers)) {
          setProviders(json.providers);
        }
      })
      .catch(() => {
        if (active) toast.error("Could not fetch server provider status.");
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateSettings = (patch: Partial<typeof aiSettings>) => {
    careerStore.saveAISettings({
      ...aiSettings,
      ...patch,
    });
    toast.success("Settings saved locally.");
  };

  const testProvider = async (
    id: Exclude<AIProviderId, "manual"> | "tavily",
    model?: string
  ) => {
    setTestingId(id);
    try {
      const res = await fetch("/api/providers/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: id, model }),
      });
      const json = (await res.json()) as ConnectionTestResult;
      setTestResults((prev) => ({ ...prev, [id]: json }));
      if (json.ok) {
        toast.success(`${id} connected (${json.latencyMs}ms).`);
      } else {
        toast.error(json.error || `${id} test failed.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Test request failed");
    } finally {
      setTestingId(null);
    }
  };

  const handleExportBackup = () => {
    const jsonText = careerStore.exportBackupJson();
    const blob = new Blob([jsonText], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `careerradar-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Workspace JSON backup downloaded.");
  };

  if (!hydrated) {
    return <div className="text-sm text-slate-500">Loading settings...</div>;
  }

  const aiProviders = providers.filter((p) => p.id !== "tavily");
  const tavily = providers.find((p) => p.id === "tavily");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            AI Providers & System Settings
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Configure active AI provider, preferred models, fallback strategy, and verify server-side API keys.
          </p>
        </div>

        <Button variant="outline" onClick={loadStatuses} disabled={loadingStatus}>
          <RefreshCw className={`h-4 w-4 ${loadingStatus ? "animate-spin" : ""}`} />
          Refresh Key Status
        </Button>
      </div>

      {/* Security Notice */}
      <Card className="border-indigo-200 bg-indigo-50/40 dark:border-indigo-900 dark:bg-indigo-950/20">
        <CardContent className="flex items-start gap-3 p-4 text-xs leading-relaxed">
          <Shield className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
          <div>
            <strong>Server-Side Key Security:</strong> API keys are read exclusively from{" "}
            <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono dark:bg-slate-800">
              .env.local
            </code>{" "}
            on the server and are never stored in <code className="font-mono">localStorage</code> or exposed via{" "}
            <code className="font-mono">NEXT_PUBLIC_</code> variables. You only need any one AI provider key configured to run AI analysis.
          </div>
        </CardContent>
      </Card>

      {/* Active & Fallback Selection */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Active AI Routing (Single-Provider Per Task)</CardTitle>
              <CardDescription>
                Each task calls only ONE selected provider—never all three providers simultaneously.
              </CardDescription>
            </div>
            <Badge variant={aiSettings.strictSingleProvider ? "success" : "warning"}>
              {aiSettings.strictSingleProvider
                ? "Strict Single-Provider Guard ON"
                : "Fallback Enabled"}
            </Badge>
          </div>
        </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-xs dark:border-emerald-900 dark:bg-emerald-950/20">
                <label className="flex items-start gap-2.5 font-medium text-emerald-900 dark:text-emerald-200 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={aiSettings.strictSingleProvider}
                    onChange={(e) =>
                      updateSettings({
                        strictSingleProvider: e.target.checked,
                        fallbackProvider: e.target.checked ? "none" : aiSettings.fallbackProvider,
                      })
                    }
                  />
                  <span>
                    <strong>Strict Single-Provider Mode (Recommended to save credits):</strong>{" "}
                    Guarantees only the single selected provider runs for each task. If that provider&apos;s key is missing or returns an error, no other paid AI provider is called automatically.
                  </span>
                </label>
              </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium">Default Primary AI Provider</label>
                    <Select
                      value={aiSettings.activeProvider}
                      onChange={(e) =>
                        updateSettings({ activeProvider: e.target.value as AIProviderId })
                      }
                    >
                      <option value="gemini">Google Gemini</option>
                      <option value="openai">OpenAI</option>
                      <option value="anthropic">Anthropic Claude</option>
                      <option value="manual">Manual / Deterministic Fallback (0 AI Credits)</option>
                    </Select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium">
                      Fallback Provider {aiSettings.strictSingleProvider && "(Locked Off in Strict Mode)"}
                    </label>
                    <Select
                      disabled={aiSettings.strictSingleProvider}
                      value={aiSettings.strictSingleProvider ? "none" : aiSettings.fallbackProvider}
                      onChange={(e) =>
                        updateSettings({
                          fallbackProvider: e.target.value as AIProviderId | "none",
                        })
                      }
                    >
                      <option value="none">No Fallback (Strict Single-Provider)</option>
                      <option value="manual">Deterministic Non-AI Fallback (0 AI Credits)</option>
                      <option value="gemini">Google Gemini</option>
                      <option value="openai">OpenAI</option>
                      <option value="anthropic">Anthropic Claude</option>
                    </Select>
                  </div>
                </div>

                  {/* Per-Task Single Provider Selection */}
                  <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                    <div className="mb-3">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                        Per-Task Provider Assignment (Optional)
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Assign a specific single provider per task, or leave on &ldquo;Use Default Primary&rdquo;.
                      </p>
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      {TASK_ROUTING_ITEMS.map((task) => {
                        const currentVal = aiSettings.taskProviders?.[task.key] ?? "default";
                        return (
                          <div
                            key={task.key}
                            className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                          >
                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                              {task.label}
                            </div>
                            <div className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">
                              {task.description}
                            </div>
                            <Select
                              value={currentVal}
                              onChange={(e) =>
                                updateSettings({
                                  taskProviders: {
                                    ...(aiSettings.taskProviders ?? {}),
                                    [task.key]: e.target.value as AIProviderId | "default",
                                  },
                                })
                              }
                              className="h-8 text-xs"
                            >
                              <option value="default">
                                Use Default Primary ({aiSettings.activeProvider})
                              </option>
                              <option value="gemini">Only Google Gemini</option>
                              <option value="openai">Only OpenAI</option>
                              <option value="anthropic">Only Anthropic Claude</option>
                              <option value="manual">Only Manual / Deterministic (0 AI Credits)</option>
                            </Select>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={aiSettings.allowResumeTransmission}
                      onChange={(e) =>
                        updateSettings({ allowResumeTransmission: e.target.checked })
                      }
                    />
                    Allow transmitting uploaded resume text to the selected external AI provider for AI-powered matching
                  </label>
                </CardContent>
              </Card>

              {/* AI Provider Cards */}
              <div className="grid gap-4 md:grid-cols-3">
                {aiProviders.map((prov) => {
                  const provKey = prov.id as Exclude<AIProviderId, "manual">;
                  const selectedModel = aiSettings.models[provKey] || prov.defaultModel || "";
                  const testRes = testResults[provKey];
                  const isActive = aiSettings.activeProvider === provKey;

                  return (
                    <Card
                      key={prov.id}
                      className={isActive ? "border-indigo-500 ring-1 ring-indigo-500/30" : ""}
                    >
                      <CardHeader>
                        <div className="flex items-center justify-between gap-2">
                          <CardTitle className="flex items-center gap-2 text-base">
                            <Cpu className="h-4 w-4 text-indigo-600" />
                            {prov.name}
                          </CardTitle>
                          <Badge variant={prov.configured ? "success" : "warning"}>
                            {prov.configured ? "Key Configured" : "Missing Key"}
                          </Badge>
                        </div>
                        <CardDescription>{prov.description}</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="text-[11px] font-mono text-slate-500">
                          Env var: {prov.envVar}
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-medium">Preferred Model</label>
                          <Select
                            value={selectedModel}
                            onChange={(e) =>
                              updateSettings({
                                models: { ...aiSettings.models, [provKey]: e.target.value },
                              })
                            }
                          >
                            {(prov.models ?? []).map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </Select>
                        </div>

                        <div className="flex gap-2">
                          <Button
                            variant={isActive ? "default" : "outline"}
                            size="sm"
                            className="flex-1"
                            onClick={() => updateSettings({ activeProvider: provKey })}
                          >
                            {isActive ? "Active" : "Set Active"}
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={testingId === provKey}
                            onClick={() => testProvider(provKey, selectedModel)}
                          >
                            {testingId === provKey ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              "Test API"
                            )}
                          </Button>
                        </div>

                        {testRes && (
                          <div
                            className={`rounded-lg p-2.5 text-xs ${testRes.ok
                                ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                                : "bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                              }`}
                          >
                            <div className="flex items-center gap-1.5 font-medium">
                              {testRes.ok ? (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5" />
                              )}
                              {testRes.ok
                                ? `Connected (${testRes.latencyMs}ms)`
                                : "Connection Failed"}
                            </div>
                            {testRes.error && <p className="mt-1 break-words">{testRes.error}</p>}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {/* Tavily Web Search Provider Card */}
              <Card>
                <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Globe className="h-4 w-4 text-indigo-600" />
                      Web Search Provider — Tavily API
                    </CardTitle>
                    <CardDescription>
                      Powers live company discovery, career page search, and public HR email research. Manual URL Import mode works without Tavily.
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={tavily?.configured ? "success" : "warning"}>
                      {tavily?.configured ? "TAVILY_API_KEY Ready" : "Not Configured"}
                    </Badge>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={testingId === "tavily"}
                      onClick={() => testProvider("tavily")}
                    >
                      {testingId === "tavily" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        "Test Search API"
                      )}
                    </Button>
                  </div>
                </CardHeader>
                {testResults.tavily && (
                  <CardContent>
                    <div
                      className={`rounded-lg p-3 text-xs ${testResults.tavily.ok
                          ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                        }`}
                    >
                      {testResults.tavily.ok
                        ? `Tavily API reachable (${testResults.tavily.latencyMs}ms).`
                        : testResults.tavily.error}
                    </div>
                  </CardContent>
                )}
              </Card>

              {/* Local Data Management */}
              <Card>
                <CardHeader>
                  <CardTitle>Local Browser Workspace Storage</CardTitle>
                  <CardDescription>
                    Currently using {(storageBytes / 1024).toFixed(1)} KB of browser localStorage.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-3">
                  <Button variant="outline" onClick={handleExportBackup}>
                    <Download className="h-4 w-4" />
                    Export JSON Backup
                  </Button>
                  <Button variant="destructive" onClick={() => setConfirmClearOpen(true)}>
                    <Trash2 className="h-4 w-4" />
                    Clear All Local Data
                  </Button>
                </CardContent>
              </Card>

              <ConfirmDialog
                open={confirmClearOpen}
                onClose={() => setConfirmClearOpen(false)}
                onConfirm={() => {
                  careerStore.clearAllResearchData();
                  toast.success("Cleared all local research, resumes, templates, and applications.");
                }}
                title="Clear Local Workspace"
                description="This will permanently delete all saved searches, companies, vacancies, contacts, resumes, email templates, and tracked applications from your browser localStorage. Your AI provider preferences will remain."
                confirmLabel="Clear Everything"
                destructive
              />
          </div>
          );
}
