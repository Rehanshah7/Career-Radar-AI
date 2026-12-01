"use client";

import * as React from "react";
import {
  Briefcase,
  Plus,
  Trash2,
  Edit3,
  ExternalLink,
  CalendarClock,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { careerStore, useCareerSnapshot } from "@/lib/client/storage";
import { formatDate, formatDateTime, generateId } from "@/lib/utils";
import type { ApplicationStatus, JobApplicationItem } from "@/types/domain";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { ConfirmDialog, Modal } from "@/components/ui/dialog";

const APPLICATION_STATUSES: ApplicationStatus[] = [
  "Interested",
  "Shortlisted",
  "Applied",
  "Recruiter Contacted",
  "Assessment",
  "Interview",
  "Rejected",
  "Offer",
];

function statusBadgeVariant(status: ApplicationStatus) {
  switch (status) {
    case "Offer":
    case "Interview":
      return "success";
    case "Applied":
    case "Recruiter Contacted":
    case "Assessment":
      return "default";
    case "Shortlisted":
    case "Interested":
      return "secondary";
    case "Rejected":
      return "danger";
  }
}

export default function ApplicationTrackerPage() {
  const { hydrated, applications, resumes, emailTemplates } = useCareerSnapshot();
  const [query, setQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<JobApplicationItem | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<JobApplicationItem | null>(null);

  const [companyName, setCompanyName] = React.useState("");
  const [jobTitle, setJobTitle] = React.useState("");
  const [jobUrl, setJobUrl] = React.useState("");
  const [status, setStatus] = React.useState<ApplicationStatus>("Interested");
  const [appliedDate, setAppliedDate] = React.useState("");
  const [followUpDate, setFollowUpDate] = React.useState("");
  const [recruiterName, setRecruiterName] = React.useState("");
  const [recruiterEmail, setRecruiterEmail] = React.useState("");
  const [resumeVersionId, setResumeVersionId] = React.useState("");
  const [emailTemplateId, setEmailTemplateId] = React.useState("");
  const [notes, setNotes] = React.useState("");

  const openCreateModal = () => {
    setEditingItem(null);
    setCompanyName("");
    setJobTitle("");
    setJobUrl("");
    setStatus("Interested");
    setAppliedDate("");
    setFollowUpDate("");
    setRecruiterName("");
    setRecruiterEmail("");
    setResumeVersionId(resumes.find((r) => r.isDefault)?.id ?? "");
    setEmailTemplateId("");
    setNotes("");
    setModalOpen(true);
  };

  const openEditModal = (item: JobApplicationItem) => {
    setEditingItem(item);
    setCompanyName(item.companyName);
    setJobTitle(item.jobTitle);
    setJobUrl(item.jobUrl ?? "");
    setStatus(item.status);
    setAppliedDate(item.appliedDate ?? "");
    setFollowUpDate(item.followUpDate ?? "");
    setRecruiterName(item.recruiterName ?? "");
    setRecruiterEmail(item.recruiterEmail ?? "");
    setResumeVersionId(item.resumeVersionId ?? "");
    setEmailTemplateId(item.emailTemplateId ?? "");
    setNotes(item.notes);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim() || !jobTitle.trim()) {
      toast.error("Company name and job title are required.");
      return;
    }

    const now = new Date().toISOString();
    const resumeObj = resumes.find((r) => r.id === resumeVersionId);

    if (editingItem) {
      const statusChanged = editingItem.status !== status;
      const updated = applications.map((a) =>
        a.id === editingItem.id
          ? {
              ...a,
              companyName: companyName.trim(),
              jobTitle: jobTitle.trim(),
              jobUrl: jobUrl.trim() || null,
              status,
              appliedDate: appliedDate || null,
              followUpDate: followUpDate || null,
              recruiterName: recruiterName.trim() || null,
              recruiterEmail: recruiterEmail.trim() || null,
              resumeVersionId: resumeVersionId || null,
              resumeLabel: resumeObj?.label ?? null,
              emailTemplateId: emailTemplateId || null,
              notes,
              history: statusChanged
                ? [
                    {
                      id: generateId("act"),
                      status,
                      note: `Status updated to ${status}`,
                      timestamp: now,
                    },
                    ...a.history,
                  ]
                : a.history,
              updatedAt: now,
            }
          : a
      );
      careerStore.saveApplications(updated);
      toast.success("Application updated.");
    } else {
      const created: JobApplicationItem = {
        id: generateId("app"),
        companyName: companyName.trim(),
        jobTitle: jobTitle.trim(),
        jobUrl: jobUrl.trim() || null,
        status,
        appliedDate: appliedDate || null,
        followUpDate: followUpDate || null,
        recruiterName: recruiterName.trim() || null,
        recruiterEmail: recruiterEmail.trim() || null,
        resumeVersionId: resumeVersionId || null,
        resumeLabel: resumeObj?.label ?? null,
        emailTemplateId: emailTemplateId || null,
        notes,
        history: [
          {
            id: generateId("act"),
            status,
            note: "Application created",
            timestamp: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      careerStore.saveApplications([created, ...applications]);
      toast.success("Application added.");
    }

    setModalOpen(false);
  };

  const quickUpdateStatus = (app: JobApplicationItem, nextStatus: ApplicationStatus) => {
    if (app.status === nextStatus) return;
    const now = new Date().toISOString();
    careerStore.saveApplications(
      applications.map((a) =>
        a.id === app.id
          ? {
              ...a,
              status: nextStatus,
              appliedDate:
                nextStatus === "Applied" && !a.appliedDate
                  ? now.slice(0, 10)
                  : a.appliedDate,
              history: [
                {
                  id: generateId("act"),
                  status: nextStatus,
                  note: `Moved to ${nextStatus}`,
                  timestamp: now,
                },
                ...a.history,
              ],
              updatedAt: now,
            }
          : a
      )
    );
    toast.success(`Updated status to ${nextStatus}.`);
  };

  const filtered = React.useMemo(() => {
    return applications.filter((a) => {
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (
        a.companyName.toLowerCase().includes(q) ||
        a.jobTitle.toLowerCase().includes(q) ||
        a.notes.toLowerCase().includes(q)
      );
    });
  }, [applications, statusFilter, query]);

  const todayIso = new Date().toISOString().slice(0, 10);

  if (!hydrated) {
    return <div className="text-sm text-slate-500">Loading application tracker...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Application Tracker
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Personal job application pipeline persisted in browser localStorage with follow-up reminders.
          </p>
        </div>

        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          Add Application
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search company, role, or notes..."
            className="sm:max-w-xs"
          />
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="sm:w-52"
          >
            <option value="all">All Statuses ({applications.length})</option>
            {APPLICATION_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st} ({applications.filter((a) => a.status === st).length})
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {/* Applications List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              <Briefcase className="mx-auto mb-2 h-8 w-8 text-slate-400" />
              No applications tracked yet. Add one manually or click Track on any vacancy in Search Results.
            </CardContent>
          </Card>
        ) : (
          filtered.map((app) => {
            const followUpDue =
              app.followUpDate &&
              app.followUpDate <= todayIso &&
              app.status !== "Rejected" &&
              app.status !== "Offer";

            return (
              <Card key={app.id}>
                <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-base">{app.jobTitle}</CardTitle>
                      <Badge variant="outline">{app.companyName}</Badge>
                      <Badge variant={statusBadgeVariant(app.status)}>{app.status}</Badge>
                      {followUpDue && (
                        <Badge variant="warning">
                          <CalendarClock className="h-3 w-3" />
                          Follow-up Due ({formatDate(app.followUpDate)})
                        </Badge>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-slate-500">
                      {app.appliedDate && <span>Applied: {formatDate(app.appliedDate)}</span>}
                      {app.followUpDate && !followUpDue && (
                        <span>Follow-up: {formatDate(app.followUpDate)}</span>
                      )}
                      {app.resumeLabel && <span>Resume: {app.resumeLabel}</span>}
                      {app.recruiterEmail && (
                        <span className="font-mono">{app.recruiterEmail}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      value={app.status}
                      onChange={(e) =>
                        quickUpdateStatus(app, e.target.value as ApplicationStatus)
                      }
                      className="h-8 w-44 text-xs"
                      aria-label={`Change status for ${app.jobTitle}`}
                    >
                      {APPLICATION_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </Select>
                    {app.jobUrl && (
                      <a href={app.jobUrl} target="_blank" rel="noopener noreferrer">
                        <Button variant="outline" size="icon" title="Open job link">
                          <ExternalLink className="h-4 w-4" />
                        </Button>
                      </a>
                    )}
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => openEditModal(app)}
                      aria-label="Edit application"
                    >
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleteTarget(app)}
                      aria-label="Delete application"
                    >
                      <Trash2 className="h-4 w-4 text-rose-500" />
                    </Button>
                  </div>
                </CardHeader>

                {(app.notes || app.history.length > 0) && (
                  <CardContent className="space-y-2 pt-0 text-xs">
                    {app.notes && (
                      <p className="rounded-lg bg-slate-50 p-2.5 text-slate-700 dark:bg-slate-950 dark:text-slate-300">
                        {app.notes}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
                      {app.history.slice(0, 3).map((h) => (
                        <span key={h.id} className="inline-flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          {h.status} ({formatDateTime(h.timestamp)})
                        </span>
                      ))}
                    </div>
                  </CardContent>
                )}
              </Card>
            );
          })
        )}
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? "Edit Application" : "Add Job Application"}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Company *</label>
              <Input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Job Title *</label>
              <Input
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Status</label>
              <Select
                value={status}
                onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
              >
                {APPLICATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Job Posting URL</label>
              <Input
                value={jobUrl}
                onChange={(e) => setJobUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Applied Date</label>
              <Input
                type="date"
                value={appliedDate}
                onChange={(e) => setAppliedDate(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Follow-up Date</label>
              <Input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Recruiter Name</label>
              <Input
                value={recruiterName}
                onChange={(e) => setRecruiterName(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Recruiter Email</label>
              <Input
                type="email"
                value={recruiterEmail}
                onChange={(e) => setRecruiterEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Resume Version</label>
              <Select
                value={resumeVersionId}
                onChange={(e) => setResumeVersionId(e.target.value)}
              >
                <option value="">None selected</option>
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Email Template Used</label>
              <Select
                value={emailTemplateId}
                onChange={(e) => setEmailTemplateId(e.target.value)}
              >
                <option value="">None selected</option>
                {emailTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.companyName} — {t.subject}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Notes</label>
            <Textarea
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Interview feedback, referrals, compensation expectations..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">
              {editingItem ? "Save Changes" : "Add Application"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          careerStore.saveApplications(
            applications.filter((a) => a.id !== deleteTarget.id)
          );
          toast.success("Application removed.");
        }}
        title="Delete Tracked Application"
        description={`Remove "${deleteTarget?.jobTitle}" at ${deleteTarget?.companyName} from your tracker?`}
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
