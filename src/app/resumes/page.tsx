"use client";

import * as React from "react";
import {
  Upload,
  FileText,
  Download,
  Trash2,
  Star,
  Eye,
  ShieldCheck,
  AlertTriangle,
  Save,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { parseResumeFile } from "@/lib/client/resume-parser";
import { careerStore, useCareerSnapshot } from "@/lib/client/storage";
import { formatDateTime } from "@/lib/utils";
import type { ResumeVersion } from "@/types/domain";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { ConfirmDialog, Modal } from "@/components/ui/dialog";

export default function ResumeManagerPage() {
  const { hydrated, resumes, aiSettings } = useCareerSnapshot();
  const [label, setLabel] = React.useState("");
  const [uploading, setUploading] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [previewResume, setPreviewResume] = React.useState<ResumeVersion | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<ResumeVersion | null>(null);
  const replaceInputRef = React.useRef<HTMLInputElement | null>(null);
  const [replaceTargetId, setReplaceTargetId] = React.useState<string | null>(null);

  const [editDraft, setEditDraft] = React.useState<ResumeVersion["extracted"] | null>(null);

  const handleFileUpload = async (file: File, replaceId?: string) => {
    setUploading(true);
    try {
      const isFirst = resumes.length === 0;
      const { resume, storageWarning } = await parseResumeFile(
        file,
        label || file.name.replace(/\.[^.]+$/, ""),
        replaceId
          ? resumes.find((r) => r.id === replaceId)?.isDefault ?? false
          : isFirst
      );

      let nextList: ResumeVersion[];
      if (replaceId) {
        nextList = resumes.map((r) =>
          r.id === replaceId ? { ...resume, id: replaceId, label: r.label } : r
        );
      } else {
        nextList = [resume, ...resumes];
      }

      const saved = careerStore.saveResumes(nextList);
      if (!saved.ok) {
        toast.error(saved.error || "Failed to save resume to localStorage.");
        return;
      }

      setLabel("");
      if (storageWarning) {
        toast.warning(storageWarning);
      } else {
        toast.success(
          replaceId
            ? `Replaced "${resume.fileName}" successfully.`
            : `Parsed & saved "${resume.label}" in browser storage.`
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to parse resume file");
    } finally {
      setUploading(false);
      setReplaceTargetId(null);
    }
  };

  const handleSetDefault = (id: string) => {
    careerStore.saveResumes(resumes.map((r) => ({ ...r, isDefault: r.id === id })));
    toast.success("Default resume updated.");
  };

  const handleDelete = (id: string) => {
    const remaining = resumes.filter((r) => r.id !== id);
    if (remaining.length > 0 && !remaining.some((r) => r.isDefault)) {
      remaining[0].isDefault = true;
    }
    careerStore.saveResumes(remaining);
    toast.success("Resume version deleted.");
  };

  const handleDownload = (resume: ResumeVersion) => {
    if (resume.previewDataUrl) {
      const a = document.createElement("a");
      a.href = resume.previewDataUrl;
      a.download = resume.fileName;
      a.click();
      return;
    }
    const blob = new Blob([resume.rawText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${resume.label}-extracted.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const startEditing = (resume: ResumeVersion) => {
    setEditingId(resume.id);
    setEditDraft({ ...resume.extracted });
  };

  const saveEdit = () => {
    if (!editingId || !editDraft) return;
    careerStore.saveResumes(
      resumes.map((r) => (r.id === editingId ? { ...r, extracted: editDraft } : r))
    );
    setEditingId(null);
    setEditDraft(null);
    toast.success("Resume profile updated.");
  };

  const toggleConsent = (checked: boolean) => {
    careerStore.saveAISettings({
      ...aiSettings,
      allowResumeTransmission: checked,
    });
    toast.success(
      checked
        ? "External AI resume transmission enabled."
        : "External AI resume transmission disabled (local scoring only)."
    );
  };

  if (!hydrated) {
    return <div className="text-sm text-slate-500">Loading resume manager...</div>;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Resume Manager
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Parse PDF & DOCX resumes directly in your browser. Manage versions, edit extracted skills, and control AI sharing consent.
        </p>
      </div>

      {/* Browser Storage & Consent Notice */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="border-amber-200 bg-amber-50/50 dark:border-amber-900 dark:bg-amber-950/20">
          <CardContent className="flex items-start gap-3 p-4 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <strong>Browser Storage Notice:</strong> Resumes are parsed locally in your browser and saved in <code className="font-mono">localStorage</code> (~5 MB total browser limit). Files up to 5 MB are parsed; binary previews are retained only for files under 500 KB.
            </div>
          </CardContent>
        </Card>

        <Card className="border-indigo-200 bg-indigo-50/40 dark:border-indigo-900 dark:bg-indigo-950/20">
          <CardContent className="flex items-start gap-3 p-4 text-xs leading-relaxed">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
            <div className="flex-1">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                External AI Consent Gate
              </div>
              <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                Never send resumes to external AI models without explicit consent.
              </p>
              <label className="mt-2 inline-flex items-center gap-2 font-medium text-indigo-700 dark:text-indigo-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={aiSettings.allowResumeTransmission}
                  onChange={(e) => toggleConsent(e.target.checked)}
                />
                Allow sending resume text to active AI provider ({aiSettings.activeProvider})
              </label>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Upload Box */}
      <Card>
        <CardHeader>
          <CardTitle>Upload Resume Version</CardTitle>
          <CardDescription>Supports PDF, DOCX, and TXT up to 5 MB (client-side extraction)</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Version Label (Optional)
            </label>
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Full-Stack Resume v3, Backend Focused"
            />
          </div>
          <div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
              <Upload className="h-4 w-4" />
              {uploading ? "Parsing..." : "Choose PDF / DOCX"}
              <input
                type="file"
                accept=".pdf,.docx,.txt"
                className="hidden"
                disabled={uploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileUpload(file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </CardContent>
      </Card>

      {/* Hidden replace input */}
      <input
        ref={replaceInputRef}
        type="file"
        accept=".pdf,.docx,.txt"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && replaceTargetId) {
            handleFileUpload(file, replaceTargetId);
          }
          e.target.value = "";
        }}
      />

      {/* Saved Versions */}
      <div className="space-y-4">
        {resumes.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              <FileText className="mx-auto mb-2 h-8 w-8 text-slate-400" />
              No resumes uploaded yet. Upload a PDF or DOCX above to enable automatic matching.
            </CardContent>
          </Card>
        ) : (
          resumes.map((res) => (
            <Card key={res.id}>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>{res.label}</CardTitle>
                    {res.isDefault && <Badge variant="success">Default</Badge>}
                    <Badge variant="outline">{res.fileType.toUpperCase()}</Badge>
                    <span className="text-xs text-slate-500">
                      {(res.fileSizeBytes / 1024).toFixed(0)} KB
                    </span>
                  </div>
                  <CardDescription className="mt-1">
                    {res.fileName} • Uploaded {formatDateTime(res.uploadedAt)}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {!res.isDefault && (
                    <Button variant="outline" size="sm" onClick={() => handleSetDefault(res.id)}>
                      <Star className="h-3.5 w-3.5" />
                      Set Default
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => setPreviewResume(res)}>
                    <Eye className="h-3.5 w-3.5" />
                    Preview
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => handleDownload(res)}>
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setReplaceTargetId(res.id);
                      replaceInputRef.current?.click();
                    }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Replace
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => startEditing(res)}>
                    Edit Fields
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setDeleteTarget(res)}
                    aria-label="Delete resume"
                  >
                    <Trash2 className="h-4 w-4 text-rose-500" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid gap-3 sm:grid-cols-4">
                  <div>
                    <span className="text-slate-500">Name:</span>{" "}
                    <span className="font-medium">{res.extracted.name || "—"}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Email:</span>{" "}
                    <span className="font-mono">{res.extracted.email || "—"}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Current Role:</span>{" "}
                    <span className="font-medium">{res.extracted.currentRole || "—"}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Experience:</span>{" "}
                    <span className="font-medium">
                      {res.extracted.experienceYears !== null
                        ? `${res.extracted.experienceYears} yrs`
                        : "—"}
                    </span>
                  </div>
                </div>

                <div>
                  <div className="mb-1 text-slate-500">
                    Extracted Skills ({res.extracted.skills.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {res.extracted.skills.length === 0 ? (
                      <span className="text-slate-400">No dictionary skills matched — click Edit Fields to add.</span>
                    ) : (
                      res.extracted.skills.map((sk) => (
                        <Badge key={sk} variant="secondary">
                          {sk}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Edit Extracted Fields Modal */}
      <Modal
        open={Boolean(editingId && editDraft)}
        onClose={() => {
          setEditingId(null);
          setEditDraft(null);
        }}
        title="Edit Extracted Resume Details"
        description="Review and refine parsed fields used for resume matching and email personalization."
      >
        {editDraft && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Candidate Name</label>
                <Input
                  value={editDraft.name}
                  onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Email</label>
                <Input
                  value={editDraft.email}
                  onChange={(e) => setEditDraft({ ...editDraft, email: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Phone</label>
                <Input
                  value={editDraft.phone}
                  onChange={(e) => setEditDraft({ ...editDraft, phone: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Current Role</label>
                <Input
                  value={editDraft.currentRole}
                  onChange={(e) => setEditDraft({ ...editDraft, currentRole: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Years of Experience</label>
                <Input
                  type="number"
                  step="0.5"
                  value={editDraft.experienceYears ?? ""}
                  onChange={(e) =>
                    setEditDraft({
                      ...editDraft,
                      experienceYears: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">
                Skills (comma-separated)
              </label>
              <Input
                value={editDraft.skills.join(", ")}
                onChange={(e) =>
                  setEditDraft({
                    ...editDraft,
                    skills: e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Education (one per line)</label>
              <Textarea
                value={editDraft.education.join("\n")}
                onChange={(e) =>
                  setEditDraft({
                    ...editDraft,
                    education: e.target.value
                      .split("\n")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Projects (one per line)</label>
              <Textarea
                value={editDraft.projects.join("\n")}
                onChange={(e) =>
                  setEditDraft({
                    ...editDraft,
                    projects: e.target.value
                      .split("\n")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setEditingId(null);
                  setEditDraft(null);
                }}
              >
                Cancel
              </Button>
              <Button onClick={saveEdit}>
                <Save className="h-4 w-4" />
                Save Changes
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Preview Modal */}
      <Modal
        open={Boolean(previewResume)}
        onClose={() => setPreviewResume(null)}
        title={previewResume ? `Resume Preview — ${previewResume.label}` : "Preview"}
        maxWidthClass="max-w-3xl"
      >
        {previewResume && (
          <div className="space-y-4">
            {previewResume.fileType === "pdf" && previewResume.previewDataUrl ? (
              <iframe
                src={previewResume.previewDataUrl}
                className="h-[60vh] w-full rounded-lg border border-slate-200 dark:border-slate-800"
                title="PDF Resume Preview"
              />
            ) : (
              <div className="max-h-[60vh] overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed dark:border-slate-800 dark:bg-slate-950">
                {previewResume.rawText}
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) handleDelete(deleteTarget.id);
        }}
        title="Delete Resume Version"
        description={`Are you sure you want to delete "${deleteTarget?.label}" from local browser storage?`}
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
