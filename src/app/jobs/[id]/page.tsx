"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ExternalLink,
  Sparkles,
  Mail,
  PlusCircle,
  MapPin,
  Briefcase,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  careerStore,
  resolveAIConfigForTask,
  useCareerSnapshot,
} from "@/lib/client/storage";
import { calculateTransparentMatch } from "@/lib/matching";
import { generateId } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function JobDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { hydrated, vacancies, companies, resumes, aiSettings } = useCareerSnapshot();
  const [matching, setMatching] = React.useState(false);

  const job = vacancies.find((v) => v.id === params.id);
  const company = job ? companies.find((c) => c.id === job.companyId) : undefined;
  const defaultResume = resumes.find((r) => r.isDefault) ?? resumes[0] ?? null;

  if (!hydrated) {
    return <div className="text-sm text-slate-500">Loading vacancy details...</div>;
  }

  if (!job) {
    return (
      <div className="space-y-4">
        <Link href="/results">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back to Results
          </Button>
        </Link>
        <Card>
          <CardContent className="p-8 text-center text-sm text-slate-500">
            Vacancy record not found in local workspace.
          </CardContent>
        </Card>
      </div>
    );
  }

  const runMatch = async (useAI: boolean) => {
    if (!defaultResume) {
      toast.error("Please upload a resume in Resume Manager first.");
      return;
    }
    if (useAI && aiSettings.activeProvider !== "manual" && !aiSettings.allowResumeTransmission) {
      toast.warning(
        "Enable resume transmission consent in Resume Manager or Settings to run external AI matching. Running local formula instead."
      );
      useAI = false;
    }
    setMatching(true);
    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: job.id,
          resumeId: defaultResume.id,
          resumeText: defaultResume.rawText,
          resumeSkills: defaultResume.extracted.skills,
          resumeExperienceYears: defaultResume.extracted.experienceYears,
          resumeCurrentRole: defaultResume.extracted.currentRole,
          jobTitle: job.jobTitle,
          companyName: job.companyName,
          jobDescription: job.description,
          jobRequiredSkills: job.requiredSkills,
          jobExperience: job.experience,
          jobLevel: job.jobLevel,
          jobLocation: job.location,
          useAI,
          resumeConsent: aiSettings.allowResumeTransmission,
          aiConfig: resolveAIConfigForTask(aiSettings, "resumeMatching"),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Match failed");
      careerStore.updateVacancy(job.id, { matchAnalysis: json.match });
      toast.success(`Match calculated: ${json.match.overallScore}%`);
    } catch (err) {
      const local = calculateTransparentMatch({
        jobId: job.id,
        resumeId: defaultResume.id,
        resumeText: defaultResume.rawText,
        resumeSkills: defaultResume.extracted.skills,
        resumeExperienceYears: defaultResume.extracted.experienceYears,
        resumeCurrentRole: defaultResume.extracted.currentRole,
        jobTitle: job.jobTitle,
        jobDescription: job.description,
        jobRequiredSkills: job.requiredSkills,
        jobExperience: job.experience,
        jobLevel: job.jobLevel,
        jobLocation: job.location,
      });
      careerStore.updateVacancy(job.id, { matchAnalysis: local });
      toast.warning(
        err instanceof Error ? `${err.message}. Used local scoring.` : "Used local scoring."
      );
    } finally {
      setMatching(false);
    }
  };

  const trackApplication = () => {
    const existing = careerStore.getApplications();
    if (existing.some((a) => a.jobId === job.id)) {
      router.push("/applications");
      return;
    }
    const now = new Date().toISOString();
    careerStore.saveApplications([
      {
        id: generateId("app"),
        companyId: job.companyId,
        companyName: job.companyName,
        jobId: job.id,
        jobTitle: job.jobTitle,
        jobUrl: job.jobUrl,
        status: "Interested",
        recruiterEmail: company?.publicHrEmail ?? null,
        resumeVersionId: defaultResume?.id ?? null,
        resumeLabel: defaultResume?.label ?? null,
        notes: "",
        history: [
          {
            id: generateId("act"),
            status: "Interested",
            note: "Tracked from Job Details",
            timestamp: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
      ...existing,
    ]);
    toast.success("Added to Application Tracker.");
  };

  const match = job.matchAnalysis;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/results">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back to Results
          </Button>
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => runMatch(false)} disabled={matching}>
            Local Match Formula
          </Button>
          <Button size="sm" onClick={() => runMatch(true)} disabled={matching}>
            <Sparkles className="h-4 w-4" />
            {matching ? "Scoring..." : "AI Resume Match"}
          </Button>
          <Link
            href={`/emails?company=${encodeURIComponent(job.companyName)}&role=${encodeURIComponent(
              job.jobTitle
            )}&email=${encodeURIComponent(company?.publicHrEmail ?? "")}`}
          >
            <Button variant="outline" size="sm">
              <Mail className="h-4 w-4" />
              Draft Email
            </Button>
          </Link>
          <Button variant="secondary" size="sm" onClick={trackApplication}>
            <PlusCircle className="h-4 w-4" />
            Track Application
          </Button>
        </div>
      </div>

      {/* Vacancy Header */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <CardTitle className="text-xl">{job.jobTitle}</CardTitle>
              <CardDescription className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                <Link
                  href={`/companies/${job.companyId}`}
                  className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  {job.companyName}
                </Link>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {job.location}
                </span>
                {job.workMode && <span>• {job.workMode}</span>}
                {job.experience && (
                  <span className="inline-flex items-center gap-1">
                    <Briefcase className="h-3.5 w-3.5" />
                    {job.experience}
                  </span>
                )}
                {job.salary && <span>• {job.salary}</span>}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                variant={
                  job.vacancyStatus === "verified_active"
                    ? "success"
                    : job.vacancyStatus === "appears_active"
                      ? "warning"
                      : "secondary"
                }
              >
                {job.vacancyStatus.replace("_", " ")}
              </Badge>
              <a
                href={job.applicationUrl || job.jobUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button size="sm">
                  Open Posting <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </a>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {job.requiredSkills.length > 0 && (
            <div>
              <div className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                Extracted Required Skills
              </div>
              <div className="flex flex-wrap gap-1.5">
                {job.requiredSkills.map((sk) => (
                  <Badge key={sk} variant="secondary">
                    {sk}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
              Job Description Excerpt
            </div>
            <div className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              {job.description}
            </div>
          </div>

          <div className="text-xs text-slate-500">
            Source URL:{" "}
            <a
              href={job.jobUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-600 underline dark:text-indigo-400 break-all"
            >
              {job.jobUrl}
            </a>
          </div>
        </CardContent>
      </Card>

      {/* Transparent Resume Match Breakdown */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Resume Match Analysis</CardTitle>
              <CardDescription>
                {match
                  ? `Evaluated via ${match.analyzedBy} • ${match.scoringFormula}`
                  : "Run Local Match Formula or AI Resume Match to score this vacancy."}
              </CardDescription>
            </div>
            {match && (
              <Badge
                variant={
                  match.overallScore >= 75
                    ? "success"
                    : match.overallScore >= 50
                      ? "warning"
                      : "danger"
                }
                className="px-3 py-1 text-sm"
              >
                Overall: {match.overallScore}/100
              </Badge>
            )}
          </div>
        </CardHeader>

        {match && (
          <CardContent className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-4">
              {[
                { label: "Technical Skills (50%)", val: match.technicalSkillScore },
                { label: "Experience (25%)", val: match.experienceScore },
                { label: "Job Level (15%)", val: match.jobLevelScore },
                { label: "Location (10%)", val: match.locationScore },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                >
                  <div className="text-xs text-slate-500">{m.label}</div>
                  <div className="mt-1 text-xl font-bold">{m.val}%</div>
                </div>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-4 dark:border-emerald-900 dark:bg-emerald-950/20">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  Matching Skills ({match.matchingSkills.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {match.matchingSkills.length === 0 ? (
                    <span className="text-xs text-slate-500">None detected</span>
                  ) : (
                    match.matchingSkills.map((s) => (
                      <Badge key={s} variant="success">
                        {s}
                      </Badge>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-amber-200/70 bg-amber-50/40 p-4 dark:border-amber-900 dark:bg-amber-950/20">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  <AlertCircle className="h-4 w-4" />
                  Missing / Gap Skills ({match.missingSkills.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {match.missingSkills.length === 0 ? (
                    <span className="text-xs text-slate-500">No gaps flagged</span>
                  ) : (
                    match.missingSkills.map((s) => (
                      <Badge key={s} variant="warning">
                        {s}
                      </Badge>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Resume Improvement Suggestions
                </h4>
                <ul className="list-disc space-y-1 pl-4 text-xs text-slate-700 dark:text-slate-300">
                  {match.improvementSuggestions.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Interview Preparation Topics
                </h4>
                <ul className="list-disc space-y-1 pl-4 text-xs text-slate-700 dark:text-slate-300">
                  {match.interviewTopics.map((t, idx) => (
                    <li key={idx}>{t}</li>
                  ))}
                </ul>
              </div>
            </div>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
