"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type RowSelectionState,
  type Table as TanStackTable,
} from "@tanstack/react-table";
import {
  ArrowUpDown,
  Building2,
  Briefcase,
  ExternalLink,
  FileSpreadsheet,
  Sparkles,
  Bookmark,
  PlusCircle,
  Search,
  Trash2,
  History,
} from "lucide-react";
import { toast } from "sonner";
import {
  careerStore,
  resolveAIConfigForTask,
  useCareerSnapshot,
} from "@/lib/client/storage";
import { exportCareerWorkbook } from "@/lib/client/excel-export";
import { calculateTransparentMatch } from "@/lib/matching";
import { formatDateTime, generateId } from "@/lib/utils";
import type { CompanyResult, JobVacancyResult } from "@/types/domain";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";

function VerificationBadge({ status }: { status: string }) {
  if (status === "verified" || status === "verified_active") {
    return <Badge variant="success">{status.replace("_", " ")}</Badge>;
  }
  if (status === "partially_verified" || status === "appears_active") {
    return <Badge variant="warning">{status.replace("_", " ")}</Badge>;
  }
  return <Badge variant="secondary">{status.replace("_", " ")}</Badge>;
}

function ResultsContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";

  const {
    hydrated,
    companies,
    vacancies,
    contacts,
    emailTemplates,
    searchRuns,
    resumes,
    aiSettings,
  } = useCareerSnapshot();

  const defaultResume = resumes.find((r) => r.isDefault) ?? resumes[0] ?? null;

  const [activeTab, setActiveTab] = React.useState<"vacancies" | "companies" | "history">(
    "vacancies"
  );
  const [vacancyFilter, setVacancyFilter] = React.useState<
    "all" | "verified" | "excellent"
  >("all");
  const [companyFilter, setCompanyFilter] = React.useState<
    "all" | "active_hiring" | "saved"
  >("all");
  const [selectedRunId, setSelectedRunId] = React.useState<string>("all");
  const [globalFilter, setGlobalFilter] = React.useState(initialQuery);
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});

  React.useEffect(() => {
    setGlobalFilter(initialQuery);
  }, [initialQuery]);

  React.useEffect(() => {
    setRowSelection({});
  }, [activeTab]);

  const filteredCompanies = React.useMemo(() => {
    return companies.filter((c) => {
      if (selectedRunId !== "all" && c.searchRunId !== selectedRunId) return false;
      if (companyFilter === "active_hiring" && c.hiringStatus !== "active") return false;
      if (companyFilter === "saved" && !c.saved) return false;
      return true;
    });
  }, [companies, selectedRunId, companyFilter]);

  const filteredVacancies = React.useMemo(() => {
    return vacancies.filter((v) => {
      if (selectedRunId !== "all" && v.searchRunId !== selectedRunId) return false;
      if (
        vacancyFilter === "verified" &&
        v.vacancyStatus !== "verified_active" &&
        v.verificationStatus !== "verified"
      ) {
        return false;
      }
      if (vacancyFilter === "excellent" && (v.matchAnalysis?.overallScore ?? 0) < 75) {
        return false;
      }
      return true;
    });
  }, [vacancies, selectedRunId, vacancyFilter]);

  const handleMatchJob = React.useCallback(
    async (job: JobVacancyResult) => {
      if (!defaultResume) {
        toast.error("Upload a resume in Resume Manager first to run matching.");
        return;
      }
      const baseMatch = calculateTransparentMatch({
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

        const matchAiConfig = resolveAIConfigForTask(aiSettings, "resumeMatching");
        if (matchAiConfig.activeProvider !== "manual" && aiSettings.allowResumeTransmission) {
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
                useAI: true,
                resumeConsent: true,
                aiConfig: matchAiConfig,
              }),
            });
            if (res.ok) {
              const json = await res.json();
              careerStore.updateVacancy(job.id, { matchAnalysis: json.match });
              toast.success(`Matched (${json.match.overallScore}%) via ${json.match.analyzedBy}`);
              return;
            }
          } catch {
            // fallback to local deterministic score below
          }
        }

        careerStore.updateVacancy(job.id, { matchAnalysis: baseMatch });
        toast.success(`Matched (${baseMatch.overallScore}%) using transparent local formula.`);
      },
      [defaultResume, aiSettings]
  );

  const handleTrackApplication = React.useCallback(
    (job: JobVacancyResult) => {
      const existing = careerStore.getApplications();
      if (existing.some((a) => a.jobId === job.id || (a.jobUrl && a.jobUrl === job.jobUrl))) {
        toast.info("This job is already in your Application Tracker.");
        return;
      }
      const comp = companies.find((c) => c.id === job.companyId);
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
          recruiterEmail: comp?.publicHrEmail ?? null,
          resumeVersionId: defaultResume?.id ?? null,
          resumeLabel: defaultResume?.label ?? null,
          notes: "",
          history: [
            {
              id: generateId("act"),
              status: "Interested",
              note: "Added from Search Results",
              timestamp: now,
            },
          ],
          createdAt: now,
          updatedAt: now,
        },
        ...existing,
      ]);
      toast.success(`Added "${job.jobTitle}" to Application Tracker.`);
    },
    [companies, defaultResume]
  );

  const companyColumns = React.useMemo<ColumnDef<CompanyResult>[]>(
    () => [
      {
        id: "select",
        header: ({ table }) => (
          <input
            type="checkbox"
            checked={table.getIsAllPageRowsSelected()}
            onChange={table.getToggleAllPageRowsSelectedHandler()}
            aria-label="Select all companies"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            checked={row.getIsSelected()}
            onChange={row.getToggleSelectedHandler()}
            aria-label={`Select ${row.original.name}`}
          />
        ),
      },
      {
        accessorKey: "name",
        header: ({ column }) => (
          <button
            type="button"
            className="flex items-center gap-1 font-semibold cursor-pointer"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Company <ArrowUpDown className="h-3.5 w-3.5" />
          </button>
        ),
        cell: ({ row }) => (
          <div>
            <Link
              href={`/companies/${row.original.id}`}
              className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              {row.original.name}
            </Link>
            <div className="text-xs text-slate-500">{row.original.domain}</div>
          </div>
        ),
      },
      { accessorKey: "industry", header: "Industry" },
      {
        accessorKey: "employeeCount",
        header: "Size",
        cell: ({ row }) => row.original.employeeCount || "—",
      },
      { accessorKey: "location", header: "Location" },
      {
        accessorKey: "verificationStatus",
        header: "Verification",
        cell: ({ row }) => <VerificationBadge status={row.original.verificationStatus} />,
      },
      {
        accessorKey: "publicHrEmail",
        header: "Public HR Email",
        cell: ({ row }) =>
          row.original.publicHrEmail ? (
            <span className="font-mono text-xs">{row.original.publicHrEmail}</span>
          ) : (
            <span className="text-xs text-slate-400">Not listed</span>
          ),
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => careerStore.toggleSaveCompany(row.original.id)}
              title="Bookmark company"
            >
              <Bookmark
                className={`h-4 w-4 ${row.original.saved ? "fill-indigo-600 text-indigo-600" : ""
                  }`}
              />
            </Button>
            {row.original.website && (
              <a
                href={row.original.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Open website"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            )}
          </div>
        ),
      },
    ],
    []
  );

  const vacancyColumns = React.useMemo<ColumnDef<JobVacancyResult>[]>(
    () => [
      {
        id: "select",
        header: ({ table }) => (
          <input
            type="checkbox"
            checked={table.getIsAllPageRowsSelected()}
            onChange={table.getToggleAllPageRowsSelectedHandler()}
            aria-label="Select all vacancies"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            checked={row.getIsSelected()}
            onChange={row.getToggleSelectedHandler()}
            aria-label={`Select ${row.original.jobTitle}`}
          />
        ),
      },
      {
        accessorKey: "jobTitle",
        header: ({ column }) => (
          <button
            type="button"
            className="flex items-center gap-1 font-semibold cursor-pointer"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Role <ArrowUpDown className="h-3.5 w-3.5" />
          </button>
        ),
        cell: ({ row }) => (
          <div className="max-w-xs">
            <Link
              href={`/jobs/${row.original.id}`}
              className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              {row.original.jobTitle}
            </Link>
            <div className="mt-0.5 text-xs text-slate-500">
              <Link href={`/companies/${row.original.companyId}`} className="hover:underline">
                {row.original.companyName}
              </Link>
            </div>
          </div>
        ),
      },
      { accessorKey: "location", header: "Location" },
      {
        accessorKey: "workMode",
        header: "Mode",
        cell: ({ row }) => row.original.workMode || "—",
      },
      {
        accessorKey: "vacancyStatus",
        header: "Status",
        cell: ({ row }) => <VerificationBadge status={row.original.vacancyStatus} />,
      },
      {
        id: "matchScore",
        header: "Match",
        accessorFn: (row) => row.matchAnalysis?.overallScore ?? -1,
        cell: ({ row }) => {
          const score = row.original.matchAnalysis?.overallScore;
          if (score === undefined || score === null) {
            return (
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleMatchJob(row.original)}
              >
                <Sparkles className="h-3 w-3" />
                Match
              </Button>
            );
          }
          return (
            <Badge
              variant={score >= 75 ? "success" : score >= 50 ? "warning" : "danger"}
            >
              {score}%
            </Badge>
          );
        },
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleTrackApplication(row.original)}
              title="Add to Application Tracker"
            >
              <PlusCircle className="h-4 w-4" />
              Track
            </Button>
            <a
              href={row.original.applicationUrl || row.original.jobUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Open original job posting"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        ),
      },
    ],
    [handleMatchJob, handleTrackApplication]
  );

  const companyTable = useReactTable({
    data: filteredCompanies,
    columns: companyColumns,
    state: { globalFilter, sorting, rowSelection },
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const vacancyTable = useReactTable({
    data: filteredVacancies,
    columns: vacancyColumns,
    state: { globalFilter, sorting, rowSelection },
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const selectedRowsCount = Object.keys(rowSelection).length;

  const handleExport = async (onlySelected: boolean) => {
    const selectedCompanies =
      onlySelected && activeTab === "companies"
        ? companyTable.getSelectedRowModel().rows.map((r) => r.original)
        : filteredCompanies;

    const selectedVacancies =
      onlySelected && activeTab === "vacancies"
        ? vacancyTable.getSelectedRowModel().rows.map((r) => r.original)
        : filteredVacancies;

    if (selectedCompanies.length === 0 && selectedVacancies.length === 0) {
      toast.info("No records match the current export selection.");
      return;
    }

    await exportCareerWorkbook({
      companies: selectedCompanies,
      vacancies: selectedVacancies,
      contacts,
      emailTemplates,
      latestRun: searchRuns[0] ?? null,
    });
    toast.success("Excel workbook exported.");
  };

  if (!hydrated) {
    return <div className="text-sm text-slate-500">Loading local results...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Search Results & Intelligence
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Explore verified sources, match vacancies with your resume, and export multi-sheet Excel reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedRowsCount > 0 && activeTab !== "history" && (
            <Button variant="outline" onClick={() => handleExport(true)}>
              <FileSpreadsheet className="h-4 w-4" />
              Export Selected ({selectedRowsCount})
            </Button>
          )}
          <Button variant="outline" onClick={() => handleExport(false)}>
            <FileSpreadsheet className="h-4 w-4" />
            Export All to Excel
          </Button>
          <Link href="/search">
            <Button>
              <Search className="h-4 w-4" />
              New Search
            </Button>
          </Link>
        </div>
      </div>

      {/* Tabs + Filters Bar */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            <Button
              variant={activeTab === "vacancies" ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveTab("vacancies")}
            >
              <Briefcase className="h-3.5 w-3.5" />
              Job Vacancies ({filteredVacancies.length})
            </Button>
            <Button
              variant={activeTab === "companies" ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveTab("companies")}
            >
              <Building2 className="h-3.5 w-3.5" />
              Companies ({filteredCompanies.length})
            </Button>
            <Button
              variant={activeTab === "history" ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveTab("history")}
            >
              <History className="h-3.5 w-3.5" />
              Search History ({searchRuns.length})
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTab !== "history" && (
              <>
                <Input
                  value={globalFilter}
                  onChange={(e) => setGlobalFilter(e.target.value)}
                  placeholder="Filter table..."
                  className="w-48"
                />
                <Select
                  value={selectedRunId}
                  onChange={(e) => setSelectedRunId(e.target.value)}
                  className="w-48"
                >
                  <option value="all">All Search Runs</option>
                  {searchRuns.map((run) => (
                    <option key={run.id} value={run.id}>
                      {run.criteria.jobTitle} ({new Date(run.createdAt).toLocaleDateString()})
                    </option>
                  ))}
                </Select>
              </>
            )}

            {activeTab === "vacancies" && (
              <Select
                value={vacancyFilter}
                onChange={(e) =>
                  setVacancyFilter(e.target.value as "all" | "verified" | "excellent")
                }
                className="w-44"
              >
                <option value="all">All Vacancies</option>
                <option value="verified">Verified Active Only</option>
                <option value="excellent">Excellent Matches (75%+)</option>
              </Select>
            )}

            {activeTab === "companies" && (
              <Select
                value={companyFilter}
                onChange={(e) =>
                  setCompanyFilter(e.target.value as "all" | "active_hiring" | "saved")
                }
                className="w-44"
              >
                <option value="all">All Companies</option>
                <option value="active_hiring">Active Hiring</option>
                <option value="saved">Bookmarked Only</option>
              </Select>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Main Content */}
      {activeTab === "history" ? (
        <Card>
          <CardHeader>
            <CardTitle>Search Run History</CardTitle>
          </CardHeader>
          <CardContent>
            {searchRuns.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No past search runs saved in localStorage yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {searchRuns.map((run) => (
                  <div
                    key={run.id}
                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{run.criteria.jobTitle}</span>
                        <Badge variant="outline">{run.searchProviderUsed}</Badge>
                        <Badge variant="secondary">{run.providerUsed}</Badge>
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        {formatDateTime(run.createdAt)} • {run.companiesCount} companies •{" "}
                        {run.vacanciesCount} vacancies • {run.contactsCount} contacts
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSelectedRunId(run.id);
                          setActiveTab("vacancies");
                        }}
                      >
                        Filter Results
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => careerStore.deleteSearchRun(run.id)}
                        title="Delete run history entry"
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : activeTab === "companies" ? (
        <DataTableView table={companyTable} />
      ) : (
        <DataTableView table={vacancyTable} />
      )}
    </div>
  );
}

function DataTableView<TData>({ table }: { table: TanStackTable<TData> }) {
  return (
    <Card>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <th key={header.id} className="px-4 py-3 font-medium">
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                          header.column.columnDef.header,
                          header.getContext()
                        )}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={table.getAllColumns().length}
                    className="px-4 py-12 text-center text-sm text-slate-500"
                  >
                    No records found. Start a{" "}
                    <Link href="/search" className="text-indigo-600 underline">
                      New Job Search
                    </Link>{" "}
                    or use Manual URL Import mode.
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-900/50"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-3 align-top">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800">
          <div>
            Page {table.getState().pagination.pageIndex + 1} of{" "}
            {Math.max(1, table.getPageCount())}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              Next
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function SearchResultsPage() {
  return (
    <React.Suspense
      fallback={<div className="p-6 text-sm text-slate-500">Loading search results...</div>}
    >
      <ResultsContent />
    </React.Suspense>
  );
}
