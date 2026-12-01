"use client";

import ExcelJS from "exceljs";
import type {
  CompanyResult,
  EmailTemplateItem,
  JobVacancyResult,
  RecruiterContactResult,
  SearchRunRecord,
} from "@/types/domain";

export interface ExcelExportPayload {
  companies: CompanyResult[];
  vacancies: JobVacancyResult[];
  contacts: RecruiterContactResult[];
  emailTemplates: EmailTemplateItem[];
  latestRun?: SearchRunRecord | null;
  filename?: string;
}

function styleHeaderRow(sheet: ExcelJS.Worksheet) {
  const headerRow = sheet.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF312E81" },
    };
    cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FF4F46E5" } },
    };
  });
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  if (sheet.columnCount > 0) {
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: sheet.columnCount },
    };
  }
}

function applyHyperlink(cell: ExcelJS.Cell, url?: string | null, label?: string) {
  if (!url) {
    cell.value = "—";
    return;
  }
  const safeUrl = url.startsWith("http") || url.startsWith("mailto:") ? url : `https://${url}`;
  cell.value = { text: label || safeUrl, hyperlink: safeUrl };
  cell.font = { color: { argb: "FF2563EB" }, underline: true };
}

export async function exportCareerWorkbook(payload: ExcelExportPayload): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CareerRadar AI";
  workbook.created = new Date();

  // Sheet 1: Company Information
  const s1 = workbook.addWorksheet("Company Information");
  s1.columns = [
    { header: "Company name", key: "name", width: 26 },
    { header: "Industry", key: "industry", width: 22 },
    { header: "Company size", key: "size", width: 18 },
    { header: "Location", key: "location", width: 26 },
    { header: "Website", key: "website", width: 30 },
    { header: "LinkedIn", key: "linkedin", width: 32 },
    { header: "Career page", key: "careers", width: 34 },
    { header: "Hiring status", key: "hiring", width: 16 },
    { header: "HR email", key: "email", width: 28 },
    { header: "Source", key: "source", width: 34 },
  ];
  styleHeaderRow(s1);

  const uniqueCompanies = Array.from(
    new Map(payload.companies.map((c) => [(c.domain || c.name).toLowerCase(), c])).values()
  );
  for (const c of uniqueCompanies) {
    const row = s1.addRow({
      name: c.name,
      industry: c.industry,
      size: c.employeeCount || "Not listed",
      location: c.localOffice || c.location || c.headquarters || "Not specified",
      website: c.website || "",
      linkedin: c.linkedinUrl || "",
      careers: c.careersPage || "",
      hiring: c.hiringStatus,
      email: c.publicHrEmail || "Not publicly listed",
      source: c.sources[0]?.url || "",
    });
    row.alignment = { vertical: "top", wrapText: true };
    applyHyperlink(row.getCell("website"), c.website);
    applyHyperlink(row.getCell("linkedin"), c.linkedinUrl);
    applyHyperlink(row.getCell("careers"), c.careersPage);
    if (c.publicHrEmail) {
      applyHyperlink(row.getCell("email"), `mailto:${c.publicHrEmail}`, c.publicHrEmail);
    }
    applyHyperlink(row.getCell("source"), c.sources[0]?.url);
  }

  // Sheet 2: Job Vacancies
  const s2 = workbook.addWorksheet("Job Vacancies");
  s2.columns = [
    { header: "Company", key: "company", width: 24 },
    { header: "Job title", key: "title", width: 28 },
    { header: "Location", key: "location", width: 22 },
    { header: "Job description", key: "description", width: 44 },
    { header: "Skills", key: "skills", width: 28 },
    { header: "Experience", key: "experience", width: 16 },
    { header: "Job level", key: "level", width: 15 },
    { header: "Work mode", key: "workMode", width: 14 },
    { header: "Salary", key: "salary", width: 18 },
    { header: "Posting date", key: "postingDate", width: 16 },
    { header: "Match score", key: "matchScore", width: 14 },
    { header: "Vacancy status", key: "status", width: 18 },
    { header: "Job link", key: "jobUrl", width: 34 },
    { header: "Application link", key: "appUrl", width: 34 },
  ];
  styleHeaderRow(s2);

  const uniqueJobs = Array.from(
    new Map(payload.vacancies.map((v) => [v.jobUrl.toLowerCase(), v])).values()
  );
  for (const v of uniqueJobs) {
    const score = v.matchAnalysis?.overallScore ?? null;
    const row = s2.addRow({
      company: v.companyName,
      title: v.jobTitle,
      location: v.location,
      description: v.description,
      skills: v.requiredSkills.join(", ") || "See posting",
      experience: v.experience || "Not specified",
      level: v.jobLevel || "Not specified",
      workMode: v.workMode || "Not specified",
      salary: v.salary || "Not disclosed",
      postingDate: v.postingDate || "Not listed",
      matchScore: score !== null ? score : "Not matched",
      status: v.vacancyStatus,
      jobUrl: v.jobUrl,
      appUrl: v.applicationUrl || v.jobUrl,
    });
    row.alignment = { vertical: "top", wrapText: true };
    applyHyperlink(row.getCell("jobUrl"), v.jobUrl);
    applyHyperlink(row.getCell("appUrl"), v.applicationUrl || v.jobUrl);

    if (score !== null) {
      const scoreCell = row.getCell("matchScore");
      scoreCell.numFmt = '0"%"';
      scoreCell.font = { bold: true };
      scoreCell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: {
          argb: score >= 75 ? "FFD1FAE5" : score >= 50 ? "FFFEF3C7" : "FFFFE4E6",
        },
      };
    }
  }

  // Sheet 3: Recruiter Contacts
  const s3 = workbook.addWorksheet("Recruiter Contacts");
  s3.columns = [
    { header: "Company", key: "company", width: 24 },
    { header: "Recruiter", key: "recruiter", width: 24 },
    { header: "Designation", key: "designation", width: 24 },
    { header: "Public email", key: "email", width: 30 },
    { header: "LinkedIn", key: "linkedin", width: 34 },
    { header: "Source", key: "source", width: 36 },
    { header: "Verification", key: "verification", width: 18 },
  ];
  styleHeaderRow(s3);

  for (const rc of payload.contacts) {
    const row = s3.addRow({
      company: rc.companyName,
      recruiter: rc.recruiterName || "Careers / HR Team",
      designation: rc.designation || rc.contactType,
      email: rc.publicEmail || "Not publicly listed",
      linkedin: rc.linkedinUrl || "",
      source: rc.sourceUrl,
      verification: rc.verificationStatus,
    });
    row.alignment = { vertical: "top", wrapText: true };
    if (rc.publicEmail) {
      applyHyperlink(row.getCell("email"), `mailto:${rc.publicEmail}`, rc.publicEmail);
    }
    applyHyperlink(row.getCell("linkedin"), rc.linkedinUrl);
    applyHyperlink(row.getCell("source"), rc.sourceUrl);
  }

  // Sheet 4: Email Templates
  const s4 = workbook.addWorksheet("Email Templates");
  s4.columns = [
    { header: "Company", key: "company", width: 24 },
    { header: "Job title", key: "jobTitle", width: 26 },
    { header: "Recipient", key: "recipient", width: 28 },
    { header: "Subject", key: "subject", width: 36 },
    { header: "Body", key: "body", width: 64 },
  ];
  styleHeaderRow(s4);

  for (const em of payload.emailTemplates) {
    const row = s4.addRow({
      company: em.companyName,
      jobTitle: em.jobTitle,
      recipient: em.recipientEmail || em.recipientName || "Hiring Team",
      subject: em.subject,
      body: em.body,
    });
    row.alignment = { vertical: "top", wrapText: true };
  }

  // Sheet 5: Search Summary
  const s5 = workbook.addWorksheet("Search Summary");
  s5.columns = [
    { header: "Metric / Field", key: "metric", width: 32 },
    { header: "Value", key: "value", width: 68 },
  ];
  styleHeaderRow(s5);

  const verifiedCount = uniqueJobs.filter((v) => v.vacancyStatus === "verified_active").length;
  const unverifiedCount = uniqueJobs.length - verifiedCount;
  const criteriaSummary = payload.latestRun
    ? `${payload.latestRun.criteria.jobTitle} | ${[
        payload.latestRun.criteria.city,
        payload.latestRun.criteria.state,
        payload.latestRun.criteria.country,
      ]
        .filter(Boolean)
        .join(", ")}`
    : "Combined Local Workspace Export";

  const summaryRows = [
    { metric: "Search criteria", value: criteriaSummary },
    {
      metric: "Search date",
      value: payload.latestRun?.createdAt
        ? new Date(payload.latestRun.createdAt).toLocaleString()
        : new Date().toLocaleString(),
    },
    { metric: "AI provider", value: payload.latestRun?.providerUsed || "N/A" },
    { metric: "Companies discovered", value: uniqueCompanies.length },
    { metric: "Vacancies found", value: uniqueJobs.length },
    { metric: "Verified vacancies", value: verifiedCount },
    { metric: "Unverified vacancies", value: unverifiedCount },
    { metric: "Recruiter contacts", value: payload.contacts.length },
    {
      metric: "Verification notice",
      value:
        "Public contact details and hiring statuses must be independently verified on official company portals prior to outreach.",
    },
  ];
  for (const item of summaryRows) {
    const r = s5.addRow(item);
    r.alignment = { vertical: "top", wrapText: true };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download =
    payload.filename ||
    `CareerRadar-AI-Report-${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
