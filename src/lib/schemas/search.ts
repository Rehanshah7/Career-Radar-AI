import { z } from "zod";

export const JOB_LEVELS = [
  "Internship",
  "Fresher",
  "Junior",
  "Mid-level",
  "Senior",
  "Lead",
  "Manager",
  "Director",
] as const;

export const EMPLOYMENT_TYPES = [
  "Full-time",
  "Part-time",
  "Contract",
  "Internship",
] as const;

export const WORK_MODES = ["On-site", "Hybrid", "Remote", "Any"] as const;

export const COMPANY_CATEGORIES = [
  "IT / Software",
  "Accounting / Finance",
  "Healthcare",
  "Banking",
  "Fintech",
  "Manufacturing",
  "Consulting",
  "Education",
  "Retail",
  "E-commerce",
  "Telecommunications",
  "Other",
] as const;

export const COMPANY_TYPES = [
  "Product-based",
  "Service-based",
  "MNC",
  "Startup",
  "Enterprise",
  "Any",
] as const;

export const POSTED_WITHIN_OPTIONS = [
  { value: "24h", label: "Last 24 hours" },
  { value: "3d", label: "Last 3 days" },
  { value: "7d", label: "Last 7 days" },
  { value: "15d", label: "Last 15 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "any", label: "Any time" },
] as const;

export const jobSearchSchema = z
  .object({
    jobTitle: z
      .string()
      .trim()
      .min(2, "Job title must be at least 2 characters")
      .max(120, "Job title is too long"),
    jobDescription: z.string().max(4000).optional().default(""),
    requiredSkills: z.array(z.string().trim().min(1)).max(40).default([]),
    minExperience: z
      .union([z.number().min(0).max(50), z.nan()])
      .optional()
      .transform((v) => (typeof v === "number" && !Number.isNaN(v) ? v : undefined)),
    maxExperience: z
      .union([z.number().min(0).max(50), z.nan()])
      .optional()
      .transform((v) => (typeof v === "number" && !Number.isNaN(v) ? v : undefined)),
    jobLevel: z.enum([...JOB_LEVELS, ""]).optional().default(""),
    employmentType: z.enum([...EMPLOYMENT_TYPES, ""]).optional().default(""),
    workMode: z.enum(WORK_MODES).default("Any"),

    companyName: z.string().trim().max(150).optional().default(""),
    minEmployees: z
      .union([z.number().int().min(1).max(1000000), z.nan()])
      .optional()
      .transform((v) => (typeof v === "number" && !Number.isNaN(v) ? v : undefined)),
    maxEmployees: z
      .union([z.number().int().min(1).max(1000000), z.nan()])
      .optional()
      .transform((v) => (typeof v === "number" && !Number.isNaN(v) ? v : undefined)),
    companyCategory: z.enum([...COMPANY_CATEGORIES, ""]).optional().default(""),
    companyType: z.enum(COMPANY_TYPES).default("Any"),
    companyWebsite: z
      .string()
      .trim()
      .optional()
      .default("")
      .refine(
        (val) => {
          if (!val) return true;
          try {
            const u = new URL(val.startsWith("http") ? val : `https://${val}`);
            return u.protocol === "http:" || u.protocol === "https:";
          } catch {
            return false;
          }
        },
        { message: "Enter a valid http(s) website URL" }
      ),

    country: z.string().trim().min(1, "Country is required"),
    state: z.string().trim().optional().default(""),
    city: z.string().trim().optional().default(""),
    additionalCities: z.array(z.string().trim().min(1)).max(15).default([]),
    nearbyAreas: z.boolean().default(false),

    onlyActiveVacancies: z.boolean().default(true),
    postedWithin: z.enum(["24h", "3d", "7d", "15d", "30d", "any"]).default("30d"),
    minCompanySize: z
      .union([z.number().int().min(1).max(1000000), z.nan()])
      .optional()
      .transform((v) => (typeof v === "number" && !Number.isNaN(v) ? v : undefined)),
    maxResults: z.number().int().min(1).max(25).default(8),
    includeHrContacts: z.boolean().default(true),
    includeCareerPages: z.boolean().default(true),
    includeResumeMatching: z.boolean().default(true),
    includeEmailGeneration: z.boolean().default(false),

    searchMode: z.enum(["live", "manual_urls"]).default("live"),
    manualUrls: z.array(z.string().trim().url("Invalid URL")).max(20).default([]),
  })
  .superRefine((data, ctx) => {
    if (
      data.minExperience !== undefined &&
      data.maxExperience !== undefined &&
      data.minExperience > data.maxExperience
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Minimum experience cannot exceed maximum experience",
        path: ["maxExperience"],
      });
    }
    if (
      data.minEmployees !== undefined &&
      data.maxEmployees !== undefined &&
      data.minEmployees > data.maxEmployees
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Minimum employees cannot exceed maximum employees",
        path: ["maxEmployees"],
      });
    }
    if (data.searchMode === "manual_urls" && data.manualUrls.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Add at least one public company, career, or job URL for Manual URL mode",
        path: ["manualUrls"],
      });
    }
  });

export type JobSearchFormValues = z.input<typeof jobSearchSchema>;
export type ParsedJobSearchCriteria = z.output<typeof jobSearchSchema>;
