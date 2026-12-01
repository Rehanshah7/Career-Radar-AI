"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  Briefcase,
  Users,
  Sparkles,
  CheckCircle2,
  Bookmark,
} from "lucide-react";
import { toast } from "sonner";
import {
  careerStore,
  resolveAIConfigForTask,
  useCareerSnapshot,
} from "@/lib/client/storage";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function CompanyDetailsPage() {
  const params = useParams<{ id: string }>();
  const { hydrated, companies, vacancies, contacts, aiSettings } = useCareerSnapshot();
  const [analyzing, setAnalyzing] = React.useState(false);

  const company = companies.find((c) => c.id === params.id);
  const companyVacancies = vacancies.filter((v) => v.companyId === params.id);
  const companyContacts = contacts.filter((c) => c.companyId === params.id);

  if (!hydrated) {
    return <div className="text-sm text-slate-500">Loading company profile...</div>;
  }

  if (!company) {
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
            Company record not found in local workspace.
          </CardContent>
        </Card>
      </div>
    );
  }

  const runDeepAIAnalysis = async () => {
    setAnalyzing(true);
    try {
      const res = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "analyzeCompany",
          aiConfig: resolveAIConfigForTask(aiSettings, "companyAnalysis"),
          payload: {
            companyName: company.name,
            website: company.website,
            snippets: company.sources.map((s) => ({
              url: s.url,
              title: s.title,
              content: s.snippet || company.sourceDescription || company.name,
            })),
            targetLocation: company.location,
            targetCategory: company.industry,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Analysis failed");
      const updated = companies.map((c) =>
        c.id === company.id
          ? {
            ...c,
            industry: json.data.industry || c.industry,
            companyType: json.data.companyType || c.companyType,
            employeeCount: json.data.estimatedEmployeeCount || c.employeeCount,
            headquarters: json.data.headquarters || c.headquarters,
            aiSummary: json.data.summary || c.aiSummary,
            suitabilityScore: json.data.suitabilityScore,
            suitabilityReason: json.data.suitabilityReason,
          }
          : c
      );
      careerStore.saveCompanies(updated);
      toast.success(`Company analyzed via ${json.providerUsed}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to analyze company");
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/results">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back to Results
          </Button>
        </Link>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => careerStore.toggleSaveCompany(company.id)}
          >
            <Bookmark
              className={`h-4 w-4 ${company.saved ? "fill-indigo-600 text-indigo-600" : ""}`}
            />
            {company.saved ? "Bookmarked" : "Bookmark"}
          </Button>
          <Button size="sm" onClick={runDeepAIAnalysis} disabled={analyzing}>
            <Sparkles className="h-4 w-4" />
            {analyzing ? "Analyzing..." : "Refresh AI Summary"}
          </Button>
        </div>
      </div>

      {/* Company Overview */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <Building2 className="h-6 w-6 text-indigo-600" />
                <CardTitle className="text-xl">{company.name}</CardTitle>
                <Badge
                  variant={
                    company.verificationStatus === "verified"
                      ? "success"
                      : company.verificationStatus === "partially_verified"
                        ? "warning"
                        : "secondary"
                  }
                >
                  {company.verificationStatus.replace("_", " ")}
                </Badge>
              </div>
              <CardDescription className="mt-2 flex flex-wrap gap-3 text-xs">
                <span>{company.industry}</span>
                {company.companyType && <span>• {company.companyType}</span>}
                {company.employeeCount && <span>• {company.employeeCount} employees</span>}
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {company.location}
                </span>
              </CardDescription>
            </div>

            <div className="flex flex-wrap gap-2">
              {company.website && (
                <a href={company.website} target="_blank" rel="noopener noreferrer">
                  <Button variant="outline" size="sm">
                    <Globe className="h-3.5 w-3.5" />
                    Website
                  </Button>
                </a>
              )}
              {company.careersPage && (
                <a href={company.careersPage} target="_blank" rel="noopener noreferrer">
                  <Button variant="outline" size="sm">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Careers Page
                  </Button>
                </a>
              )}
              {company.linkedinUrl && (
                <a href={company.linkedinUrl} target="_blank" rel="noopener noreferrer">
                  <Button variant="outline" size="sm">
                    LinkedIn
                  </Button>
                </a>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Source-Verified Facts
            </div>
            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Headquarters:</dt>
                <dd className="font-medium">{company.headquarters || "Not specified"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Local Office:</dt>
                <dd className="font-medium">{company.localOffice || "Not specified"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Public HR Email:</dt>
                <dd className="font-mono">{company.publicHrEmail || "Not publicly listed"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Hiring Status:</dt>
                <dd className="capitalize">{company.hiringStatus.replace("_", " ")}</dd>
              </div>
            </dl>
            {company.sourceDescription && (
              <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
                {company.sourceDescription}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-4 dark:border-indigo-900 dark:bg-indigo-950/20">
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                AI-Generated Profile Summary
              </span>
              {typeof company.suitabilityScore === "number" && (
                <Badge variant="default">Fit: {company.suitabilityScore}/100</Badge>
              )}
            </div>
            <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {company.aiSummary || "No AI summary generated yet. Click Refresh AI Summary above."}
            </p>
            {company.suitabilityReason && (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {company.suitabilityReason}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Discovered Vacancies */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Briefcase className="h-4 w-4 text-indigo-600" />
            Discovered Vacancies ({companyVacancies.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {companyVacancies.length === 0 ? (
            <p className="text-xs text-slate-500">No specific vacancies linked to this company yet.</p>
          ) : (
            companyVacancies.map((v) => (
              <div
                key={v.id}
                className="flex flex-col gap-2 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800"
              >
                <div>
                  <Link
                    href={`/jobs/${v.id}`}
                    className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    {v.jobTitle}
                  </Link>
                  <div className="mt-1 text-xs text-slate-500">
                    {v.location} • {v.workMode || "Mode unspecified"} •{" "}
                    {v.experience || "Experience unspecified"}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {v.matchAnalysis && (
                    <Badge variant="success">{v.matchAnalysis.overallScore}% Match</Badge>
                  )}
                  <Link href={`/jobs/${v.id}`}>
                    <Button size="sm" variant="outline">
                      Inspect Vacancy
                    </Button>
                  </Link>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Public Contacts & Evidence Links */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-indigo-600" />
              Public HR / Recruiter Contacts ({companyContacts.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {companyContacts.length === 0 ? (
              <p className="text-xs text-slate-500">
                No public recruiter contacts found for this company.
              </p>
            ) : (
              companyContacts.map((rc) => (
                <div
                  key={rc.id}
                  className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div className="font-medium">{rc.recruiterName || "Careers / HR Contact"}</div>
                  {rc.designation && <div className="text-slate-500">{rc.designation}</div>}
                  {rc.publicEmail && (
                    <div className="mt-1 flex items-center gap-1 font-mono text-indigo-600 dark:text-indigo-400">
                      <Mail className="h-3 w-3" />
                      {rc.publicEmail}
                    </div>
                  )}
                  <a
                    href={rc.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-slate-500 underline"
                  >
                    Source evidence <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Evidence & Source URLs</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {company.sources.map((src, i) => (
              <div
                key={i}
                className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
              >
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 font-medium text-indigo-600 hover:underline dark:text-indigo-400 break-all"
                >
                  {src.url}
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
                {src.title && <div className="mt-1 text-slate-500">{src.title}</div>}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
