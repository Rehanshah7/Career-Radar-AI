"use client";

  import * as React from "react";
  import Link from "next/link";
  import {
    Building2,
    Briefcase,
    CheckCircle2,
    Users,
    Sparkles,
    Send,
    Search,
    FileSpreadsheet,
    FileText,
    Settings,
    ArrowRight,
    Clock,
  } from "lucide-react";
  import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    PieChart,
    Pie,
    Cell,
    CartesianGrid,
  } from "recharts";
  import { toast } from "sonner";
  import { useCareerSnapshot } from "@/lib/client/storage";
  import { exportCareerWorkbook } from "@/lib/client/excel-export";
  import { formatDateTime } from "@/lib/utils";
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
  import { Button } from "@/components/ui/button";
  import { Badge } from "@/components/ui/badge";
  import { Skeleton } from "@/components/ui/skeleton";

  const CHART_COLORS = ["#4f46e5", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6"];

  export default function DashboardPage() {
    const {
      hydrated,
      companies,
      vacancies,
      contacts,
      applications,
      emailTemplates,
      searchRuns,
      resumes,
    } = useCareerSnapshot();

    const stats = React.useMemo(() => {
      const activeVacancies = vacancies.filter((v) => v.vacancyStatus !== "closed").length;
      const verifiedVacancies = vacancies.filter(
        (v) => v.vacancyStatus === "verified_active" || v.verificationStatus === "verified"
      ).length;
      const publicHrContacts = contacts.filter((c) => Boolean(c.publicEmail)).length;
      const excellentMatches = vacancies.filter(
        (v) => (v.matchAnalysis?.overallScore ?? 0) >= 75
      ).length;
      const submittedApps = applications.filter((a) =>
        ["Applied", "Recruiter Contacted", "Assessment", "Interview", "Offer"].includes(a.status)
      ).length;

      return {
        companiesCount: companies.length,
        activeVacancies,
        verifiedVacancies,
        publicHrContacts,
        excellentMatches,
        submittedApps,
      };
    }, [companies, vacancies, contacts, applications]);

    const vacanciesByCity = React.useMemo(() => {
      const map = new Map<string, number>();
      for (const v of vacancies) {
        const city = v.location?.split(",")[0]?.trim() || "Unspecified";
        map.set(city, (map.get(city) ?? 0) + 1);
      }
      return Array.from(map.entries())
        .map(([city, count]) => ({ city, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 6);
    }, [vacancies]);

    const companiesByCategory = React.useMemo(() => {
      const map = new Map<string, number>();
      for (const c of companies) {
        const cat = c.industry || "Other";
        map.set(cat, (map.get(cat) ?? 0) + 1);
      }
      return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
    }, [companies]);

    const matchDistribution = React.useMemo(() => {
      const buckets = [
        { range: "0–49%", count: 0 },
        { range: "50–74%", count: 0 },
        { range: "75–100%", count: 0 },
        { range: "Unscored", count: 0 },
      ];
      for (const v of vacancies) {
        const s = v.matchAnalysis?.overallScore;
        if (s === undefined || s === null) buckets[3].count++;
        else if (s < 50) buckets[0].count++;
        else if (s < 75) buckets[1].count++;
        else buckets[2].count++;
      }
      return buckets.filter((b) => b.count > 0);
    }, [vacancies]);

    const applicationStatusData = React.useMemo(() => {
      const map = new Map<string, number>();
      for (const a of applications) {
        map.set(a.status, (map.get(a.status) ?? 0) + 1);
      }
      return Array.from(map.entries()).map(([status, count]) => ({ status, count }));
    }, [applications]);

    const handleExportAll = async () => {
      if (companies.length === 0 && vacancies.length === 0 && contacts.length === 0) {
        toast.info("Nothing to export yet. Run a search or import company URLs first.");
        return;
      }
      await exportCareerWorkbook({
        companies,
        vacancies,
        contacts,
        emailTemplates,
        latestRun: searchRuns[0] ?? null,
      });
      toast.success("Excel workbook downloaded.");
    };

    if (!hydrated) {
      return (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-28 w-full" />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Skeleton className="h-72 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        </div>
      );
    }

    const kpiCards = [
      {
        label: "Companies Discovered",
        value: stats.companiesCount,
        icon: Building2,
        color: "text-indigo-600 dark:text-indigo-400",
        bg: "bg-indigo-50 dark:bg-indigo-950/60",
      },
      {
        label: "Active Vacancies",
        value: stats.activeVacancies,
        icon: Briefcase,
        color: "text-sky-600 dark:text-sky-400",
        bg: "bg-sky-50 dark:bg-sky-950/60",
      },
      {
        label: "Verified Vacancies",
        value: stats.verifiedVacancies,
        icon: CheckCircle2,
        color: "text-emerald-600 dark:text-emerald-400",
        bg: "bg-emerald-50 dark:bg-emerald-950/60",
      },
      {
        label: "Public HR Contacts",
        value: stats.publicHrContacts,
        icon: Users,
        color: "text-violet-600 dark:text-violet-400",
        bg: "bg-violet-50 dark:bg-violet-950/60",
      },
      {
        label: "Excellent Matches (75%+)",
        value: stats.excellentMatches,
        icon: Sparkles,
        color: "text-amber-600 dark:text-amber-400",
        bg: "bg-amber-50 dark:bg-amber-950/60",
      },
      {
        label: "Applications Submitted",
        value: stats.submittedApps,
        icon: Send,
        color: "text-rose-600 dark:text-rose-400",
        bg: "bg-rose-50 dark:bg-rose-950/60",
      },
    ];

    const hasAnyData =
      companies.length > 0 || vacancies.length > 0 || applications.length > 0 || resumes.length > 0;

    return (
              <div className="space-y-6">
                {/* Header & Quick Actions */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                      Recruitment Intelligence Dashboard
                    </h1>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        Live metrics computed strictly from your local browser research workspace.
                      </p>
                  </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link href="/search">
                        <Button>
                          <Search className="h-4 w-4" />
                          New Job Search
                        </Button>
                      </Link>
                      <Button variant="outline" onClick={handleExportAll}>
                        <FileSpreadsheet className="h-4 w-4" />
                        Export Excel
                      </Button>
                    </div>
                </div>

                {/* Onboarding Banner if empty */}
                {!hasAnyData && (
                  <Card className="border-indigo-200 bg-linear-to-r from-indigo-50/80 via-white to-sky-50/70 dark:border-indigo-900 dark:from-indigo-950/40 dark:via-slate-900 dark:to-slate-900">
                    <CardContent className="flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between">
                      <div className="space-y-1.5">
                        <Badge variant="default">Database-Free & API-Key Secure</Badge>
                        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                          Start your first live job & company discovery
                        </h2>
                        <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-300">
                          Configure any one AI key (Gemini, OpenAI, or Claude) and optionally Tavily in{" "}
                          <code className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-xs dark:bg-slate-800">
                            .env.local
                          </code>
                          , or immediately inspect public career URLs using Manual URL Import mode.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Link href="/resumes">
                          <Button variant="outline">
                            <FileText className="h-4 w-4" />
                            Upload Resume
                          </Button>
                        </Link>
                        <Link href="/settings">
                          <Button variant="outline">
                            <Settings className="h-4 w-4" />
                            Check Providers
                          </Button>
                        </Link>
                        <Link href="/search">
                          <Button>
                            Launch Search
                            <ArrowRight className="h-4 w-4" />
                          </Button>
                        </Link>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* 6 KPI Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                  {kpiCards.map((kpi) => {
                    const Icon = kpi.icon;
                    return (
                      <Card key={kpi.label} className="transition-shadow hover:shadow-sm">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${kpi.bg} ${kpi.color}`}>
                              <Icon className="h-4 w-4" />
                            </span>
                          </div>
                          <div className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                            {kpi.value}
                          </div>
                          <div className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                            {kpi.label}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>

                {/* 4 Charts */}
                <div className="grid gap-6 lg:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle>Vacancies by City</CardTitle>
                      <CardDescription>Distribution of discovered job openings by location</CardDescription>
                    </CardHeader>
                    <CardContent className="h-64">
                      {vacanciesByCity.length === 0 ? (
                        <EmptyChartState text="No vacancies discovered yet." />
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={vacanciesByCity}>
                            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                            <XAxis dataKey="city" tick={{ fontSize: 12 }} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                            <Tooltip />
                            <Bar dataKey="count" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Companies by Category</CardTitle>
                      <CardDescription>Industry breakdown of researched companies</CardDescription>
                    </CardHeader>
                    <CardContent className="h-64">
                      {companiesByCategory.length === 0 ? (
                        <EmptyChartState text="No companies discovered yet." />
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={companiesByCategory}
                              dataKey="value"
                              nameKey="name"
                              cx="50%"
                              cy="50%"
                              outerRadius={82}
                              label={({ name, value }) => `${name} (${value})`}
                            >
                              {companiesByCategory.map((_, i) => (
                                <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                              ))}
                            </Pie>
                            <Tooltip />
                          </PieChart>
                        </ResponsiveContainer>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Match Score Distribution</CardTitle>
                      <CardDescription>Resume compatibility scores across discovered vacancies</CardDescription>
                    </CardHeader>
                    <CardContent className="h-64">
                      {matchDistribution.length === 0 ? (
                        <EmptyChartState text="Upload a resume and match vacancies to see score buckets." />
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={matchDistribution}>
                            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                            <XAxis dataKey="range" tick={{ fontSize: 12 }} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                            <Tooltip />
                            <Bar dataKey="count" fill="#10b981" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Application Status</CardTitle>
                      <CardDescription>Pipeline stages from your local Application Tracker</CardDescription>
                    </CardHeader>
                    <CardContent className="h-64">
                      {applicationStatusData.length === 0 ? (
                        <EmptyChartState text="No applications tracked yet." />
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={applicationStatusData} layout="vertical">
                            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                            <YAxis type="category" dataKey="status" width={120} tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Bar dataKey="count" fill="#0ea5e9" radius={[0, 6, 6, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </CardContent>
                  </Card>
                </div>

                {/* Recent Search History */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                      <CardTitle>Recent Search Runs</CardTitle>
                      <CardDescription>Persisted in localStorage with provider & result counts</CardDescription>
                    </div>
                    <Link href="/results">
                      <Button variant="outline" size="sm">
                        View All Results
                      </Button>
                    </Link>
                  </CardHeader>
                  <CardContent>
                    {searchRuns.length === 0 ? (
                      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-800">
                        <Clock className="h-8 w-8 text-slate-400" />
                        <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                          No search runs recorded yet
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Your live search history and discovered results will appear here.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200 dark:divide-slate-800">
                        {searchRuns.slice(0, 6).map((run) => (
                          <div
                            key={run.id}
                            className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-slate-900 dark:text-slate-100">
                                  {run.criteria.jobTitle}
                                </span>
                                {run.criteria.companyName && (
                                  <Badge variant="outline">{run.criteria.companyName}</Badge>
                                )}
                                <Badge
                                  variant={
                                    run.status === "completed"
                                      ? "success"
                                      : run.status === "configuration_required"
                                        ? "warning"
                                        : "secondary"
                                  }
                                >
                                  {run.status}
                                </Badge>
                              </div>
                              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                {[run.criteria.city, run.criteria.state, run.criteria.country]
                                  .filter(Boolean)
                                  .join(", ")}{" "}
                                • {formatDateTime(run.createdAt)} • AI: {run.providerUsed} • Search:{" "}
                                {run.searchProviderUsed}
                              </div>
                            </div>
                            <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                              <span>{run.companiesCount} companies</span>
                              <span>{run.vacanciesCount} vacancies</span>
                              <span>{run.contactsCount} contacts</span>
                              <Link href="/results">
                                <Button variant="ghost" size="sm">
                                  Open
                                </Button>
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
              );
}

              function EmptyChartState({text}: {text: string }) {
  return (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                {text}
              </div>
              );
}
