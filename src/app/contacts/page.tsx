"use client";

import * as React from "react";
import Link from "next/link";
import {
  Users,
  Mail,
  ExternalLink,
  Trash2,
  FileSpreadsheet,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import { careerStore, useCareerSnapshot } from "@/lib/client/storage";
import { exportCareerWorkbook } from "@/lib/client/excel-export";
import { generateId } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/dialog";

export default function RecruiterContactsPage() {
  const { hydrated, contacts, companies, vacancies, emailTemplates, searchRuns } =
    useCareerSnapshot();

  const [query, setQuery] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState("all");
  const [addOpen, setAddOpen] = React.useState(false);

  const [newCompany, setNewCompany] = React.useState("");
  const [newName, setNewName] = React.useState("");
  const [newDesignation, setNewDesignation] = React.useState("");
  const [newEmail, setNewEmail] = React.useState("");
  const [newLinkedin, setNewLinkedin] = React.useState("");
  const [newSourceUrl, setNewSourceUrl] = React.useState("");

  const filtered = React.useMemo(() => {
    return contacts.filter((c) => {
      if (typeFilter !== "all" && c.contactType !== typeFilter) return false;
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (
        c.companyName.toLowerCase().includes(q) ||
        (c.recruiterName ?? "").toLowerCase().includes(q) ||
        (c.publicEmail ?? "").toLowerCase().includes(q) ||
        (c.designation ?? "").toLowerCase().includes(q)
      );
    });
  }, [contacts, query, typeFilter]);

  const handleAddManualContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompany.trim() || !newSourceUrl.trim()) {
      toast.error("Company name and public source URL are required.");
      return;
    }
    try {
      new URL(newSourceUrl.trim());
    } catch {
      toast.error("Please enter a valid public source URL.");
      return;
    }

    careerStore.mergeContacts([
      {
        id: generateId("cnt"),
        companyId: generateId("comp"),
        companyName: newCompany.trim(),
        recruiterName: newName.trim() || null,
        designation: newDesignation.trim() || null,
        publicEmail: newEmail.trim() || null,
        linkedinUrl: newLinkedin.trim() || null,
        contactType: newEmail.trim()
          ? /career/i.test(newEmail)
            ? "careers_email"
            : "hr_email"
          : newLinkedin.trim()
            ? "recruiter_profile"
            : "contact_page",
        sourceUrl: newSourceUrl.trim(),
        verificationStatus: newEmail.trim() ? "verified" : "partially_verified",
        discoveredAt: new Date().toISOString(),
      },
    ]);
    setAddOpen(false);
    setNewCompany("");
    setNewName("");
    setNewDesignation("");
    setNewEmail("");
    setNewLinkedin("");
    setNewSourceUrl("");
    toast.success("Public recruiter contact added.");
  };

  if (!hydrated) {
    return <div className="text-sm text-slate-500">Loading recruiter contacts...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Recruiter & HR Contacts
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Only publicly listed HR emails, careers contacts, and recruiter profiles with source links. Zero guessed emails.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Verified Contact
          </Button>
          <Button
            variant="outline"
            onClick={async () => {
              await exportCareerWorkbook({
                companies,
                vacancies,
                contacts: filtered,
                emailTemplates,
                latestRun: searchRuns[0] ?? null,
              });
              toast.success("Contacts included in Excel export.");
            }}
          >
            <FileSpreadsheet className="h-4 w-4" />
            Export Excel
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search company, recruiter, email..."
            className="sm:max-w-xs"
          />
          <Select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="sm:w-52"
          >
            <option value="all">All Contact Types</option>
            <option value="hr_email">HR Email</option>
            <option value="careers_email">Careers Email</option>
            <option value="recruiter_profile">Recruiter Profile</option>
            <option value="contact_page">Contact Page</option>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-indigo-600" />
            Discovered Contacts ({filtered.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900/60">
                <tr>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Contact / Designation</th>
                  <th className="px-4 py-3">Public Email</th>
                  <th className="px-4 py-3">Type & Verification</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-500">
                      No public HR or recruiter contacts discovered yet.
                    </td>
                  </tr>
                ) : (
                  filtered.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                      <td className="px-4 py-3 font-medium">{c.companyName}</td>
                      <td className="px-4 py-3">
                        <div>{c.recruiterName || "Careers / Talent Team"}</div>
                        {c.designation && (
                          <div className="text-xs text-slate-500">{c.designation}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {c.publicEmail ? (
                          <a
                            href={`mailto:${c.publicEmail}`}
                            className="font-mono text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            {c.publicEmail}
                          </a>
                        ) : (
                          <span className="text-xs text-slate-400">Not publicly listed</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          <Badge variant="outline">{c.contactType.replace("_", " ")}</Badge>
                          <Badge
                            variant={
                              c.verificationStatus === "verified" ? "success" : "warning"
                            }
                          >
                            {c.verificationStatus.replace("_", " ")}
                          </Badge>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <a
                          href={c.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-600 underline dark:text-indigo-400"
                        >
                          Verify Source <ExternalLink className="h-3 w-3" />
                        </a>
                        {c.linkedinUrl && (
                          <div>
                            <a
                              href={c.linkedinUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-slate-500 underline"
                            >
                              LinkedIn <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <Link
                            href={`/emails?company=${encodeURIComponent(
                              c.companyName
                            )}&email=${encodeURIComponent(
                              c.publicEmail ?? ""
                            )}&recruiter=${encodeURIComponent(c.recruiterName ?? "")}`}
                          >
                            <Button variant="outline" size="sm">
                              <Mail className="h-3.5 w-3.5" />
                              Compose
                            </Button>
                          </Link>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => careerStore.deleteContact(c.id)}
                            aria-label="Delete contact"
                          >
                            <Trash2 className="h-4 w-4 text-rose-500" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Public Recruiter Contact"
        description="Always include the public source URL where this contact was verified."
      >
        <form onSubmit={handleAddManualContact} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Company Name *</label>
            <Input
              value={newCompany}
              onChange={(e) => setNewCompany(e.target.value)}
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Recruiter Name</label>
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Designation</label>
              <Input
                value={newDesignation}
                onChange={(e) => setNewDesignation(e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Public Email</label>
              <Input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="careers@company.com"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">LinkedIn Profile URL</label>
              <Input
                value={newLinkedin}
                onChange={(e) => setNewLinkedin(e.target.value)}
                placeholder="https://linkedin.com/in/..."
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Public Source URL *</label>
            <Input
              value={newSourceUrl}
              onChange={(e) => setNewSourceUrl(e.target.value)}
              placeholder="https://company.com/careers"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Contact</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
