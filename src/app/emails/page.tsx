"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  Mail,
  Sparkles,
  Copy,
  Save,
  Trash2,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import {
  careerStore,
  resolveAIConfigForTask,
  useCareerSnapshot,
} from "@/lib/client/storage";
import { formatDateTime, generateId } from "@/lib/utils";
import type { EmailKind, EmailTemplateItem } from "@/types/domain";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";

function EmailsContent() {
  const searchParams = useSearchParams();
  const { hydrated, resumes, emailTemplates, aiSettings, vacancies } = useCareerSnapshot();
  const defaultResume = resumes.find((r) => r.isDefault) ?? resumes[0] ?? null;

  const [kind, setKind] = React.useState<EmailKind>("job_application");
  const [companyName, setCompanyName] = React.useState(searchParams.get("company") ?? "");
  const [jobTitle, setJobTitle] = React.useState(searchParams.get("role") ?? "");
  const [recipientEmail, setRecipientEmail] = React.useState(
    searchParams.get("email") ?? ""
  );
  const [recruiterName, setRecruiterName] = React.useState(
    searchParams.get("recruiter") ?? ""
  );
  const [candidateName, setCandidateName] = React.useState<string | null>(null);
  const [candidateEmail, setCandidateEmail] = React.useState<string | null>(null);
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [relevantSkills, setRelevantSkills] = React.useState<string[]>([]);
  const [generating, setGenerating] = React.useState(false);

  const effectiveCandidateName =
    candidateName ?? defaultResume?.extracted.name ?? "";
  const effectiveCandidateEmail =
    candidateEmail ?? defaultResume?.extracted.email ?? "";

  const handleGenerate = async () => {
    if (!companyName.trim() || !jobTitle.trim()) {
      toast.error("Company name and job title are required.");
      return;
    }

    setGenerating(true);
    try {
      const matchedVacancy = vacancies.find(
        (v) =>
          v.companyName.toLowerCase() === companyName.toLowerCase() &&
          v.jobTitle.toLowerCase() === jobTitle.toLowerCase()
      );

      const res = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generateEmail",
          aiConfig: resolveAIConfigForTask(aiSettings, "emailGeneration"),
          resumeConsent: aiSettings.allowResumeTransmission,
          payload: {
            kind,
            candidateName: effectiveCandidateName.trim() || "Candidate",
            candidateEmail: effectiveCandidateEmail.trim() || "candidate@example.com",
            candidateCurrentRole: defaultResume?.extracted.currentRole || "",
            candidateExperienceYears: defaultResume?.extracted.experienceYears ?? null,
            candidateSkills: defaultResume?.extracted.skills ?? [],
            companyName: companyName.trim(),
            jobTitle: jobTitle.trim(),
            jobDescription: matchedVacancy?.description ?? "",
            recruiterName: recruiterName.trim() || null,
            recipientEmail: recipientEmail.trim() || null,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Email generation failed");

      setSubject(json.data.subject);
      setBody(json.data.body);
      setRelevantSkills(json.data.relevantSkills ?? []);
      toast.success(`Generated outreach draft via ${json.providerUsed}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate email");
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveTemplate = () => {
    if (!subject.trim() || !body.trim()) {
      toast.error("Generate or write a subject and body before saving.");
      return;
    }
    const now = new Date().toISOString();
    const item: EmailTemplateItem = {
      id: generateId("tpl"),
      companyName: companyName.trim() || "General",
      jobTitle: jobTitle.trim() || "Role",
      kind,
      recipientEmail: recipientEmail.trim() || null,
      recipientName: recruiterName.trim() || null,
      subject: subject.trim(),
      body: body.trim(),
      relevantSkills,
      generatedBy: aiSettings.activeProvider,
      createdAt: now,
      updatedAt: now,
    };
    careerStore.saveEmailTemplates([item, ...emailTemplates]);
    toast.success("Email template saved locally.");
  };

  const copyText = async (text: string, label: string) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard.`);
  };

  const mailtoHref = React.useMemo(() => {
    if (!recipientEmail.trim()) return null;
    const params = new URLSearchParams({
      subject: subject || "",
      body: body || "",
    });
    return `mailto:${encodeURIComponent(recipientEmail.trim())}?${params.toString()}`;
  }, [recipientEmail, subject, body]);

  if (!hydrated) {
    return <div className="text-sm text-slate-500">Loading email workspace...</div>;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Outreach & Email Generator
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Create personalized job application emails, recruiter outreach, LinkedIn notes, and follow-ups. Emails are never sent automatically.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Generator Controls */}
        <Card>
          <CardHeader>
            <CardTitle>Compose & Personalize</CardTitle>
            <CardDescription>
              Uses your default resume skills ({defaultResume ? defaultResume.label : "none uploaded"})
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium">Message Type</label>
              <Select value={kind} onChange={(e) => setKind(e.target.value as EmailKind)}>
                <option value="job_application">Job Application Email</option>
                <option value="recruiter_outreach">Recruiter Outreach Email</option>
                <option value="linkedin_message">LinkedIn Connection Message</option>
                <option value="follow_up">Follow-up Message</option>
              </Select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Company *</label>
                <Input
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Acme Corp"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Job Title *</label>
                <Input
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="Senior Frontend Engineer"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Recruiter Name</label>
                <Input
                  value={recruiterName}
                  onChange={(e) => setRecruiterName(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Public HR Email</label>
                <Input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="careers@company.com"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Your Name</label>
                <Input
                  value={effectiveCandidateName}
                  onChange={(e) => setCandidateName(e.target.value)}
                  placeholder="Your Name"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Your Email</label>
                <Input
                  type="email"
                  value={effectiveCandidateEmail}
                  onChange={(e) => setCandidateEmail(e.target.value)}
                  placeholder="you@email.com"
                />
              </div>
            </div>

            <Button onClick={handleGenerate} disabled={generating} className="w-full">
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating Draft...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate Personalized Draft ({aiSettings.activeProvider})
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Editable Draft */}
        <Card>
          <CardHeader>
            <CardTitle>Draft Editor & Actions</CardTitle>
            <CardDescription>Review, customize, copy, save, or open in your mail client</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium">Subject</label>
                <button
                  type="button"
                  onClick={() => copyText(subject, "Subject")}
                  className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline cursor-pointer"
                >
                  <Copy className="h-3 w-3" /> Copy Subject
                </button>
              </div>
              <Input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Application for..."
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium">Message Body</label>
                <button
                  type="button"
                  onClick={() => copyText(body, "Email body")}
                  className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline cursor-pointer"
                >
                  <Copy className="h-3 w-3" /> Copy Body
                </button>
              </div>
              <Textarea
                rows={10}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Generated email body appears here..."
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={handleSaveTemplate}>
                <Save className="h-4 w-4" />
                Save Locally
              </Button>
              {mailtoHref ? (
                <a href={mailtoHref}>
                  <Button variant="outline">
                    <Mail className="h-4 w-4" />
                    Open Mail Client <ExternalLink className="h-3 w-3" />
                  </Button>
                </a>
              ) : (
                <Button variant="outline" disabled title="Enter a public recipient email to enable mailto">
                  <Mail className="h-4 w-4" />
                  Mailto (Needs Email)
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Saved Templates */}
      <Card>
        <CardHeader>
          <CardTitle>Saved Outreach Templates ({emailTemplates.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {emailTemplates.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No saved templates yet.
            </p>
          ) : (
            emailTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-col gap-2 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-start sm:justify-between dark:border-slate-800"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{tpl.subject}</span>
                    <Badge variant="outline">{tpl.kind.replace("_", " ")}</Badge>
                    <Badge variant="secondary">{tpl.companyName}</Badge>
                  </div>
                  <div className="text-xs text-slate-500">
                    {tpl.jobTitle} • {tpl.recipientEmail || "No recipient"} •{" "}
                    {formatDateTime(tpl.createdAt)}
                  </div>
                  <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                    {tpl.body}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setKind(tpl.kind);
                      setCompanyName(tpl.companyName);
                      setJobTitle(tpl.jobTitle);
                      setRecipientEmail(tpl.recipientEmail ?? "");
                      setRecruiterName(tpl.recipientName ?? "");
                      setSubject(tpl.subject);
                      setBody(tpl.body);
                    }}
                  >
                    Load
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() =>
                      careerStore.saveEmailTemplates(
                        emailTemplates.filter((x) => x.id !== tpl.id)
                      )
                    }
                  >
                    <Trash2 className="h-4 w-4 text-rose-500" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function EmailTemplatesPage() {
  return (
    <React.Suspense
      fallback={<div className="p-6 text-sm text-slate-500">Loading email workspace...</div>}
    >
      <EmailsContent />
    </React.Suspense>
  );
}
