"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Search,
  Globe,
  Link2,
  Plus,
  X,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Building2,
  MapPin,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import {
  COMPANY_CATEGORIES,
  COMPANY_TYPES,
  EMPLOYMENT_TYPES,
  JOB_LEVELS,
  POSTED_WITHIN_OPTIONS,
  WORK_MODES,
  jobSearchSchema,
  type JobSearchFormValues,
  type ParsedJobSearchCriteria,
} from "@/lib/schemas/search";
import {
  getCitiesForState,
  getCountries,
  getStatesForCountry,
} from "@/lib/client/locations";
import {
  careerStore,
  resolveAIConfigForTask,
  useCareerSnapshot,
} from "@/lib/client/storage";
import { calculateTransparentMatch } from "@/lib/matching";
import { generateId } from "@/lib/utils";
import type { DiscoveryProgressEvent } from "@/lib/server/search/discovery";
import type { EmailTemplateItem, JobVacancyResult, ProviderStatusInfo } from "@/types/domain";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export default function NewSearchPage() {
  const router = useRouter();
  const { aiSettings, resumes } = useCareerSnapshot();
  const defaultResume = resumes.find((r) => r.isDefault) ?? resumes[0] ?? null;

  const [tavilyConfigured, setTavilyConfigured] = React.useState<boolean | null>(null);
  const [skillInput, setSkillInput] = React.useState("");
  const [extraCityInput, setExtraCityInput] = React.useState("");
  const [manualUrlInput, setManualUrlInput] = React.useState("");

  const [running, setRunning] = React.useState(false);
  const [stages, setStages] = React.useState<Array<{ stage: string; detail?: string }>>([]);
  const [warnings, setWarnings] = React.useState<string[]>([]);
  const [configError, setConfigError] = React.useState<string | null>(null);

  const form = useForm<JobSearchFormValues>({
    resolver: zodResolver(jobSearchSchema),
    defaultValues: {
      jobTitle: "",
      jobDescription: "",
      requiredSkills: [],
      jobLevel: "",
      employmentType: "Full-time",
      workMode: "Any",
      companyName: "",
      companyCategory: "IT / Software",
      companyType: "Any",
      companyWebsite: "",
      country: "India",
      state: "Gujarat",
      city: "Ahmedabad",
      additionalCities: [],
      nearbyAreas: true,
      onlyActiveVacancies: true,
      postedWithin: "30d",
      maxResults: 8,
      includeHrContacts: true,
      includeCareerPages: true,
      includeResumeMatching: true,
      includeEmailGeneration: false,
      searchMode: "live",
      manualUrls: [],
    },
  });

  const country = useWatch({ control: form.control, name: "country" }) || "India";
  const state = useWatch({ control: form.control, name: "state" }) || "";
  const requiredSkills = useWatch({ control: form.control, name: "requiredSkills" }) || [];
  const additionalCities = useWatch({ control: form.control, name: "additionalCities" }) || [];
  const manualUrls = useWatch({ control: form.control, name: "manualUrls" }) || [];
  const searchMode = useWatch({ control: form.control, name: "searchMode" }) || "live";

  const statesList = React.useMemo(() => getStatesForCountry(country), [country]);
  const citiesList = React.useMemo(() => getCitiesForState(country, state), [country, state]);

  React.useEffect(() => {
    fetch("/api/providers/status")
      .then((r) => r.json())
      .then((d) => {
        const list = (d.providers ?? []) as ProviderStatusInfo[];
        const tav = list.find((p) => p.id === "tavily");
        setTavilyConfigured(Boolean(tav?.configured));
      })
      .catch(() => setTavilyConfigured(false));
  }, []);

  const addSkill = () => {
    const clean = skillInput.trim();
    if (!clean) return;
    if (!requiredSkills.includes(clean)) {
      form.setValue("requiredSkills", [...requiredSkills, clean], { shouldValidate: true });
    }
    setSkillInput("");
  };

  const addExtraCity = (cityName?: string) => {
    const clean = (cityName ?? extraCityInput).trim();
    if (!clean) return;
    if (!additionalCities.includes(clean)) {
      form.setValue("additionalCities", [...additionalCities, clean], { shouldValidate: true });
    }
    if (!cityName) setExtraCityInput("");
  };

  const addManualUrl = () => {
    const raw = manualUrlInput.trim();
    if (!raw) return;
    const normalized = raw.startsWith("http") ? raw : `https://${raw}`;
    try {
      new URL(normalized);
      if (!manualUrls.includes(normalized)) {
        form.setValue("manualUrls", [...manualUrls, normalized], { shouldValidate: true });
      }
      setManualUrlInput("");
    } catch {
      toast.error("Please enter a valid http:// or https:// URL");
    }
  };

  const onSubmit = async (values: JobSearchFormValues) => {
    const parsed: ParsedJobSearchCriteria = jobSearchSchema.parse(values);
    setRunning(true);
    setStages([{ stage: "Validating search parameters", detail: "Preparing discovery workflow..." }]);
    setWarnings([]);
    setConfigError(null);

    try {
      const res = await fetch("/api/search/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          criteria: parsed,
          aiConfig: resolveAIConfigForTask(aiSettings, "searchStructuring"),
        }),
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({ error: "Search request failed" }));
        throw new Error(err.error || "Search request failed");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finalPayload: DiscoveryProgressEvent["payload"] | null = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as DiscoveryProgressEvent;
          if (event.type === "stage" && event.stage) {
            setStages((prev) => [
              ...prev,
              { stage: event.stage!, detail: event.detail },
            ]);
          } else if (event.type === "error" && event.error) {
            throw new Error(event.error);
          } else if (event.type === "result" && event.payload) {
            finalPayload = event.payload;
          }
        }
      }

      if (!finalPayload) {
        throw new Error("Search stream ended without a final result payload.");
      }

      setWarnings(finalPayload.warnings);

      if (finalPayload.status === "configuration_required") {
        setConfigError(finalPayload.warnings[0] || "Search provider configuration required.");
        toast.warning("Tavily API key is not configured. Use Manual URL Import mode or add TAVILY_API_KEY in .env.local.");
        return;
      }

      const runId = generateId("run");
      let processedVacancies: JobVacancyResult[] = finalPayload.vacancies.map((v) => ({
        ...v,
        searchRunId: runId,
      }));

      // Step 11: Match against uploaded resume if enabled
      if (parsed.includeResumeMatching && defaultResume && processedVacancies.length > 0) {
        setStages((prev) => [
          ...prev,
          {
            stage: "Matching vacancies against default resume",
            detail: `Comparing ${processedVacancies.length} openings with "${defaultResume.label}"...`,
          },
        ]);

        const preferredLocations = [
          parsed.city,
          ...parsed.additionalCities,
          parsed.state,
          parsed.country,
        ].filter((x): x is string => Boolean(x));

        processedVacancies = processedVacancies.map((v) => ({
          ...v,
          matchAnalysis: calculateTransparentMatch({
            jobId: v.id,
            resumeId: defaultResume.id,
            resumeText: defaultResume.rawText,
            resumeSkills: defaultResume.extracted.skills,
            resumeExperienceYears: defaultResume.extracted.experienceYears,
            resumeCurrentRole: defaultResume.extracted.currentRole,
            jobTitle: v.jobTitle,
            jobDescription: v.description,
            jobRequiredSkills: v.requiredSkills,
            jobExperience: v.experience,
            jobLevel: v.jobLevel,
            jobLocation: v.location,
            preferredLocations,
          }),
        }));
      }

      // Step 12: Optional email template generation for top 3 vacancies
      if (parsed.includeEmailGeneration && processedVacancies.length > 0) {
        setStages((prev) => [
          ...prev,
          {
            stage: "Generating personalized recruiter email drafts",
            detail: "Preparing outreach templates for top discovered vacancies...",
          },
        ]);

        const existingTemplates = careerStore.getEmailTemplates();
        const newTemplates: EmailTemplateItem[] = [];

        for (const vac of processedVacancies.slice(0, 3)) {
          const comp = finalPayload.companies.find((c) => c.id === vac.companyId);
          try {
            const genRes = await fetch("/api/ai/analyze", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "generateEmail",
                aiConfig: resolveAIConfigForTask(aiSettings, "emailGeneration"),
                payload: {
                  kind: "job_application",
                  candidateName: defaultResume?.extracted.name || "Candidate",
                  candidateEmail: defaultResume?.extracted.email || "candidate@example.com",
                  candidateCurrentRole: defaultResume?.extracted.currentRole || "",
                  candidateExperienceYears: defaultResume?.extracted.experienceYears ?? null,
                  candidateSkills: defaultResume?.extracted.skills || parsed.requiredSkills,
                  companyName: vac.companyName,
                  jobTitle: vac.jobTitle,
                  jobDescription: vac.description,
                  recipientEmail: comp?.publicHrEmail || null,
                },
              }),
            });
            if (genRes.ok) {
              const genJson = await genRes.json();
              const now = new Date().toISOString();
              newTemplates.push({
                id: generateId("tpl"),
                companyId: vac.companyId,
                companyName: vac.companyName,
                jobId: vac.id,
                jobTitle: vac.jobTitle,
                kind: "job_application",
                recipientEmail: comp?.publicHrEmail || null,
                subject: genJson.data.subject,
                body: genJson.data.body,
                relevantSkills: genJson.data.relevantSkills ?? [],
                generatedBy: genJson.providerUsed,
                createdAt: now,
                updatedAt: now,
              });
            }
          } catch {
            // Non-blocking email draft error
          }
        }
        if (newTemplates.length > 0) {
          careerStore.saveEmailTemplates([...newTemplates, ...existingTemplates]);
        }
      }

      const companiesWithRun = finalPayload.companies.map((c) => ({
        ...c,
        searchRunId: runId,
      }));
      const contactsWithRun = finalPayload.contacts.map((c) => ({
        ...c,
        searchRunId: runId,
      }));

      careerStore.mergeCompanies(companiesWithRun);
      careerStore.mergeVacancies(processedVacancies);
      careerStore.mergeContacts(contactsWithRun);

      careerStore.addSearchRun({
        id: runId,
        criteria: parsed,
        createdAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        status: finalPayload.status,
        providerUsed: finalPayload.providerUsed,
        searchProviderUsed: finalPayload.searchProviderUsed,
        companiesCount: companiesWithRun.length,
        vacanciesCount: processedVacancies.length,
        verifiedVacanciesCount: processedVacancies.filter(
          (v) => v.vacancyStatus === "verified_active"
        ).length,
        contactsCount: contactsWithRun.length,
        warnings: finalPayload.warnings,
      });

      setStages((prev) => [
        ...prev,
        {
          stage: "Search completed",
          detail: `Saved ${companiesWithRun.length} companies, ${processedVacancies.length} vacancies, and ${contactsWithRun.length} contacts locally.`,
        },
      ]);

      toast.success(
        `Discovery finished: ${companiesWithRun.length} companies & ${processedVacancies.length} vacancies found.`
      );
      router.push("/results");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Search failed";
      toast.error(msg);
      setWarnings((prev) => [...prev, msg]);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            New Job & Company Discovery
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Enter role requirements, company filters, and target locations — or supply public URLs directly.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => form.setValue("searchMode", "live")}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${searchMode === "live"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Live Web Search
          </button>
          <button
            type="button"
            onClick={() => form.setValue("searchMode", "manual_urls")}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${searchMode === "manual_urls"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            Manual URL Import
          </button>
        </div>
      </div>

      {tavilyConfigured === false && searchMode === "live" && (
        <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                <strong>Tavily API key not detected in .env.local.</strong> Live web discovery requires{" "}
                <code className="rounded bg-amber-200/70 px-1 py-0.5 font-mono dark:bg-amber-900">
                  TAVILY_API_KEY
                </code>
                , or you can switch right now to <strong>Manual URL Import</strong> mode to inspect any public company or career page URL directly.
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => form.setValue("searchMode", "manual_urls")}
            >
              Switch to Manual URLs
            </Button>
          </CardContent>
        </Card>
      )}

      {configError && (
        <Card className="border-rose-300 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30">
          <CardContent className="p-4 text-sm text-rose-800 dark:text-rose-200">
            {configError}
          </CardContent>
        </Card>
      )}

      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        {/* Manual URLs Card when selected */}
        {searchMode === "manual_urls" && (
          <Card className="border-indigo-200 dark:border-indigo-900">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-indigo-600" />
                Public Company, Career & Job URLs
              </CardTitle>
              <CardDescription>
                Paste public company homepages, career portals, or job posting URLs. We inspect accessible public pages respectfully without bypassing paywalls or anti-bot gates.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input
                  value={manualUrlInput}
                  onChange={(e) => setManualUrlInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addManualUrl();
                    }
                  }}
                  placeholder="https://company.com/careers or https://jobs.example.com/role"
                />
                <Button type="button" variant="secondary" onClick={addManualUrl}>
                  <Plus className="h-4 w-4" />
                  Add URL
                </Button>
              </div>
              {form.formState.errors.manualUrls && (
                <p className="text-xs text-rose-600">{form.formState.errors.manualUrls.message}</p>
              )}
              <div className="flex flex-wrap gap-2">
                {manualUrls.map((u) => (
                  <Badge key={u} variant="default" className="gap-1.5 py-1">
                    <span className="max-w-xs truncate">{u}</span>
                    <button
                      type="button"
                      onClick={() =>
                        form.setValue(
                          "manualUrls",
                          manualUrls.filter((x) => x !== u)
                        )
                      }
                      aria-label={`Remove ${u}`}
                    >
                      <X className="h-3 w-3 cursor-pointer" />
                    </button>
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Section 1: Job Details */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              1. Job Details
            </CardTitle>
            <CardDescription>Target role, required skills, seniority, and work mode</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Job Title <span className="text-rose-500">*</span>
              </label>
              <Input
                {...form.register("jobTitle")}
                placeholder="e.g. Full Stack Engineer, React Developer, Data Analyst"
              />
              {form.formState.errors.jobTitle && (
                <p className="mt-1 text-xs text-rose-600">
                  {form.formState.errors.jobTitle.message}
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Job Description / Target Focus (Optional)
              </label>
              <Textarea
                {...form.register("jobDescription")}
                placeholder="Describe target responsibilities, domain focus, or technologies..."
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Required Skills
              </label>
              <div className="flex gap-2">
                <Input
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addSkill();
                    }
                  }}
                  placeholder="Type a skill (e.g. TypeScript, Next.js, Python) and press Enter"
                />
                <Button type="button" variant="secondary" onClick={addSkill}>
                  Add
                </Button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {requiredSkills.map((sk) => (
                  <Badge key={sk} variant="secondary" className="gap-1">
                    {sk}
                    <button
                      type="button"
                      onClick={() =>
                        form.setValue(
                          "requiredSkills",
                          requiredSkills.filter((x) => x !== sk)
                        )
                      }
                    >
                      <X className="h-3 w-3 cursor-pointer" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Min Experience (Years)
              </label>
              <Input
                type="number"
                step="0.5"
                min={0}
                max={50}
                {...form.register("minExperience", { valueAsNumber: true })}
                placeholder="e.g. 1"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Max Experience (Years)
              </label>
              <Input
                type="number"
                step="0.5"
                min={0}
                max={50}
                {...form.register("maxExperience", { valueAsNumber: true })}
                placeholder="e.g. 5"
              />
              {form.formState.errors.maxExperience && (
                <p className="mt-1 text-xs text-rose-600">
                  {form.formState.errors.maxExperience.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Job Level
              </label>
              <Select {...form.register("jobLevel")}>
                <option value="">Any Level</option>
                {JOB_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Employment Type
              </label>
              <Select {...form.register("employmentType")}>
                <option value="">Any Type</option>
                {EMPLOYMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Work Mode
              </label>
              <Select {...form.register("workMode")}>
                {WORK_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Section 2: Company Details */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-indigo-600" />
              2. Company Details
            </CardTitle>
            <CardDescription>
              Leave Company Name blank to discover matching companies, or enter one to target it specifically
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Company Name (Optional)
              </label>
              <Input
                {...form.register("companyName")}
                placeholder="Leave blank for broad discovery"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Company Website (Optional)
              </label>
              <Input
                {...form.register("companyWebsite")}
                placeholder="https://company.com"
              />
              {form.formState.errors.companyWebsite && (
                <p className="mt-1 text-xs text-rose-600">
                  {form.formState.errors.companyWebsite.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Company Category
              </label>
              <Select {...form.register("companyCategory")}>
                <option value="">Any Category</option>
                {COMPANY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Company Type
              </label>
              <Select {...form.register("companyType")}>
                {COMPANY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Minimum Employees
              </label>
              <Input
                type="number"
                min={1}
                {...form.register("minEmployees", { valueAsNumber: true })}
                placeholder="e.g. 50"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Maximum Employees
              </label>
              <Input
                type="number"
                min={1}
                {...form.register("maxEmployees", { valueAsNumber: true })}
                placeholder="e.g. 5000"
              />
              {form.formState.errors.maxEmployees && (
                <p className="mt-1 text-xs text-rose-600">
                  {form.formState.errors.maxEmployees.message}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Section 3: Location */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-indigo-600" />
              3. Location
            </CardTitle>
            <CardDescription>Dynamic Country → State → City selector plus additional cities</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Country <span className="text-rose-500">*</span>
              </label>
              <Select
                value={country}
                onChange={(e) => {
                  const nextCountry = e.target.value;
                  const nextStates = getStatesForCountry(nextCountry);
                  const firstState = nextStates[0] ?? "";
                  const nextCities = getCitiesForState(nextCountry, firstState);
                  form.setValue("country", nextCountry);
                  form.setValue("state", firstState);
                  form.setValue("city", nextCities[0] ?? "");
                }}
              >
                {getCountries().map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                State / Region
              </label>
              <Select
                value={state}
                onChange={(e) => {
                  const nextState = e.target.value;
                  const nextCities = getCitiesForState(country, nextState);
                  form.setValue("state", nextState);
                  form.setValue("city", nextCities[0] ?? "");
                }}
              >
                <option value="">All States</option>
                {statesList.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Primary City
              </label>
              <Select {...form.register("city")}>
                <option value="">Any City</option>
                {citiesList.map((ct) => (
                  <option key={ct} value={ct}>
                    {ct}
                  </option>
                ))}
              </Select>
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Additional Cities (Multi-city search)
              </label>
              <div className="flex flex-wrap gap-2">
                <Input
                  className="max-w-xs"
                  value={extraCityInput}
                  onChange={(e) => setExtraCityInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addExtraCity();
                    }
                  }}
                  placeholder="Add another city (e.g. Gandhinagar)"
                />
                <Button type="button" variant="secondary" onClick={() => addExtraCity()}>
                  Add City
                </Button>
                {citiesList
                  .filter((c) => c !== form.getValues("city") && !additionalCities.includes(c))
                  .slice(0, 4)
                  .map((quickCity) => (
                    <Button
                      key={quickCity}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => addExtraCity(quickCity)}
                    >
                      + {quickCity}
                    </Button>
                  ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {additionalCities.map((c) => (
                  <Badge key={c} variant="default" className="gap-1">
                    {c}
                    <button
                      type="button"
                      onClick={() =>
                        form.setValue(
                          "additionalCities",
                          additionalCities.filter((x) => x !== c)
                        )
                      }
                    >
                      <X className="h-3 w-3 cursor-pointer" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 sm:col-span-3">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                {...form.register("nearbyAreas")}
              />
              Include nearby metro areas / tech corridors
            </label>
          </CardContent>
        </Card>

        {/* Section 4: Additional Filters */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-indigo-600" />
              4. Additional Filters & Pipeline Options
            </CardTitle>
            <CardDescription>
              Control freshness, result count, HR contact extraction, resume matching, and email drafting
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Job Posting Date
                </label>
                <Select {...form.register("postedWithin")}>
                  {POSTED_WITHIN_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Minimum Company Size
                </label>
                <Input
                  type="number"
                  min={1}
                  {...form.register("minCompanySize", { valueAsNumber: true })}
                  placeholder="Optional"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Maximum Results (1–25)
                </label>
                <Input
                  type="number"
                  min={1}
                  max={25}
                  {...form.register("maxResults", { valueAsNumber: true })}
                />
              </div>
            </div>

            <div className="grid gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { name: "onlyActiveVacancies" as const, label: "Prefer currently active vacancies" },
                { name: "includeHrContacts" as const, label: "Discover public HR / recruiter contacts" },
                { name: "includeCareerPages" as const, label: "Verify official career pages" },
                {
                  name: "includeResumeMatching" as const,
                  label: defaultResume
                    ? `Match against "${defaultResume.label}"`
                    : "Match against resume (upload in Resume Manager)",
                },
                {
                  name: "includeEmailGeneration" as const,
                  label: "Auto-draft outreach emails for top matches",
                },
              ].map((opt) => (
                <label
                  key={opt.name}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-800 dark:text-slate-300"
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                    {...form.register(opt.name)}
                  />
                  {opt.label}
                </label>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Live Search Progress Panel */}
        {(running || stages.length > 0) && (
          <Card className="border-indigo-200 dark:border-indigo-900">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                {running ? (
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                )}
                Live Research Execution Log
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {stages.map((st, idx) => (
                <div key={idx} className="flex items-start gap-2.5 text-xs">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <div>
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      {st.stage}
                    </div>
                    {st.detail && (
                      <div className="text-slate-500 dark:text-slate-400">{st.detail}</div>
                    )}
                  </div>
                </div>
              ))}
              {warnings.length > 0 && (
                <div className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                  <div className="font-semibold">Notes & Warnings:</div>
                  <ul className="mt-1 list-disc pl-4 space-y-0.5">
                    {warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <div className="flex items-center justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => form.reset()} disabled={running}>
            Reset Form
          </Button>
          <Button type="submit" size="lg" disabled={running}>
            {running ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Researching Live Sources...
              </>
            ) : (
              <>
                <Search className="h-4 w-4" />
                Start Job & Company Research
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
