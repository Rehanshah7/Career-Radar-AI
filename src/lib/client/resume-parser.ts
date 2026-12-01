"use client";

import type { ResumeVersion } from "@/types/domain";
import { generateId } from "@/lib/utils";

export const MAX_RESUME_FILE_BYTES = 5 * 1024 * 1024; // 5 MB upload ceiling
export const MAX_LOCAL_PREVIEW_BYTES = 500 * 1024; // 500 KB preview storage cap for localStorage safety

const SKILL_DICTIONARY = [
  "TypeScript",
  "JavaScript",
  "React",
  "Next.js",
  "Node.js",
  "Python",
  "Java",
  "C++",
  "C#",
  ".NET",
  "Go",
  "Rust",
  "SQL",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Redis",
  "GraphQL",
  "REST API",
  "Docker",
  "Kubernetes",
  "AWS",
  "Azure",
  "GCP",
  "Terraform",
  "Tailwind CSS",
  "HTML",
  "CSS",
  "Git",
  "CI/CD",
  "Linux",
  "FastAPI",
  "Django",
  "Flask",
  "Spring Boot",
  "Angular",
  "Vue.js",
  "Pandas",
  "PyTorch",
  "TensorFlow",
  "Machine Learning",
  "Data Analysis",
  "Excel",
  "Power BI",
  "Tableau",
  "Figma",
  "Agile",
  "Scrum",
];

async function extractPdfText(buffer: ArrayBuffer): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const pages: string[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    pages.push(pageText);
  }
  return pages.join("\n").replace(/\s{2,}/g, " ").trim();
}

async function extractDocxText(buffer: ArrayBuffer): Promise<string> {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ arrayBuffer: buffer });
  return result.value.trim();
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read file preview"));
    reader.readAsDataURL(file);
  });
}

export function extractStructuredResumeFields(
  rawText: string,
  fallbackFileName: string
): ResumeVersion["extracted"] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const emailMatch = rawText.match(/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/);
  const phoneMatch = rawText.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4}/);

  // First non-contact short line is typically the candidate's name
  const guessedName =
    lines.find(
      (l) =>
        l.length >= 3 &&
        l.length <= 50 &&
        !l.includes("@") &&
        !/resume|curriculum|vitae|http/i.test(l)
    ) || fallbackFileName.replace(/\.[^.]+$/, "");

  const expYearsMatch = rawText.match(/(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)\s+(?:of\s+)?experience/i);
  const experienceYears = expYearsMatch ? Number(expYearsMatch[1]) : null;

  const roleMatch = rawText.match(
    /\b((?:Senior|Junior|Lead|Full[- ]Stack|Frontend|Backend|Software|Data|Product|DevOps|Cloud|AI|ML|QA)\s+(?:Engineer|Developer|Analyst|Architect|Designer|Manager|Scientist|Intern))\b/i
  );

  const lower = rawText.toLowerCase();
  const skills = SKILL_DICTIONARY.filter((skill) => {
    const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i").test(lower);
  });

  const education = lines
    .filter((l) =>
      /\b(B\.?Tech|M\.?Tech|B\.?E\.?|B\.?Sc|M\.?Sc|BCA|MCA|MBA|Bachelor|Master|University|Institute|College)\b/i.test(
        l
      )
    )
    .slice(0, 5);

  const projectLines = lines
    .filter((l) => /\b(project|built|developed|architected|implemented)\b/i.test(l))
    .slice(0, 6);

  return {
    name: guessedName,
    email: emailMatch?.[0] ?? "",
    phone: phoneMatch?.[0] ?? "",
    currentRole: roleMatch?.[1] ?? "",
    experienceYears,
    skills,
    education,
    projects: projectLines,
    summary: rawText.slice(0, 320),
  };
}

export async function parseResumeFile(
  file: File,
  label: string,
  isDefault: boolean
): Promise<{ resume: ResumeVersion; storageWarning?: string }> {
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext !== "pdf" && ext !== "docx" && ext !== "txt") {
    throw new Error("Unsupported file format. Please upload a PDF, DOCX, or TXT resume.");
  }

  if (file.size > MAX_RESUME_FILE_BYTES) {
    throw new Error(
      `File size (${(file.size / 1024 / 1024).toFixed(2)} MB) exceeds the 5 MB limit.`
    );
  }

  const buffer = await file.arrayBuffer();
  let rawText = "";
  if (ext === "pdf") {
    rawText = await extractPdfText(buffer);
  } else if (ext === "docx") {
    rawText = await extractDocxText(buffer);
  } else {
    rawText = new TextDecoder().decode(buffer);
  }

  if (!rawText || rawText.trim().length < 20) {
    throw new Error(
      "Could not extract readable text from this file. If this is a scanned image PDF, please upload a text-based PDF or DOCX."
    );
  }

  let previewDataUrl: string | null = null;
  let storageWarning: string | undefined;

  if (file.size <= MAX_LOCAL_PREVIEW_BYTES) {
    previewDataUrl = await fileToDataUrl(file);
  } else {
    storageWarning =
      "File exceeds 500 KB, so the binary preview was omitted to protect browser localStorage limits. Extracted resume text and structured profile are fully saved.";
  }

  const extracted = extractStructuredResumeFields(rawText, file.name);

  return {
    resume: {
      id: generateId("res"),
      label: label.trim() || file.name.replace(/\.[^.]+$/, ""),
      fileName: file.name,
      fileType: ext,
      fileSizeBytes: file.size,
      uploadedAt: new Date().toISOString(),
      isDefault,
      rawText: rawText.slice(0, 40_000),
      previewDataUrl,
      extracted,
    },
    storageWarning,
  };
}
