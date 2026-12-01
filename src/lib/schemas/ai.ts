import { z } from "zod";

export const aiAnalyzeCompanyOutputSchema = z.object({
  industry: z.string().default("Other"),
  companyType: z.string().nullable().default(null),
  summary: z.string().default(""),
  headquarters: z.string().nullable().default(null),
  localOfficeEvidence: z.string().nullable().default(null),
  estimatedEmployeeCount: z.string().nullable().default(null),
  suitabilityScore: z.number().min(0).max(100).default(50),
  suitabilityReason: z.string().default(""),
});

export const aiAnalyzeJobOutputSchema = z.object({
  normalizedTitle: z.string().default(""),
  extractedRequirements: z.array(z.string()).default([]),
  requiredSkills: z.array(z.string()).default([]),
  experienceText: z.string().nullable().default(null),
  jobLevel: z.string().nullable().default(null),
  workMode: z.string().nullable().default(null),
  salary: z.string().nullable().default(null),
  vacancyStatus: z
    .enum(["verified_active", "appears_active", "closed", "unknown"])
    .default("unknown"),
  relevanceScore: z.number().min(0).max(100).default(50),
  relevanceReason: z.string().default(""),
});

export const aiMatchResumeOutputSchema = z.object({
  technicalSkillScore: z.number().min(0).max(100),
  experienceScore: z.number().min(0).max(100),
  jobLevelScore: z.number().min(0).max(100),
  locationScore: z.number().min(0).max(100),
  overallScore: z.number().min(0).max(100),
  matchingSkills: z.array(z.string()).default([]),
  missingSkills: z.array(z.string()).default([]),
  relevantExperience: z.array(z.string()).default([]),
  improvementSuggestions: z.array(z.string()).default([]),
  interviewTopics: z.array(z.string()).default([]),
});

export const aiGenerateEmailOutputSchema = z.object({
  subject: z.string().min(3),
  body: z.string().min(20),
  relevantSkills: z.array(z.string()).default([]),
});

export const aiScoreOpportunityOutputSchema = z.object({
  score: z.number().min(0).max(100),
  strengths: z.array(z.string()).default([]),
  risks: z.array(z.string()).default([]),
  recommendation: z.string().default(""),
});

export const aiStructureSearchResultsOutputSchema = z.object({
  companies: z
    .array(
      z.object({
        name: z.string(),
        website: z.string().nullable().default(null),
        industry: z.string().default("Other"),
        companyType: z.string().nullable().default(null),
        employeeCount: z.string().nullable().default(null),
        headquarters: z.string().nullable().default(null),
        localOffice: z.string().nullable().default(null),
        linkedinUrl: z.string().nullable().default(null),
        careersPage: z.string().nullable().default(null),
        description: z.string().default(""),
        sourceUrl: z.string(),
      })
    )
    .default([]),
  vacancies: z
    .array(
      z.object({
        companyName: z.string(),
        jobTitle: z.string(),
        location: z.string().default("Not specified"),
        workMode: z.string().nullable().default(null),
        experience: z.string().nullable().default(null),
        jobLevel: z.string().nullable().default(null),
        salary: z.string().nullable().default(null),
        postingDate: z.string().nullable().default(null),
        requiredSkills: z.array(z.string()).default([]),
        description: z.string().default(""),
        jobUrl: z.string(),
        applicationUrl: z.string().nullable().default(null),
        vacancyStatus: z
          .enum(["verified_active", "appears_active", "closed", "unknown"])
          .default("appears_active"),
      })
    )
    .default([]),
  recruiterContacts: z
    .array(
      z.object({
        companyName: z.string(),
        recruiterName: z.string().nullable().default(null),
        designation: z.string().nullable().default(null),
        publicEmail: z.string().nullable().default(null),
        linkedinUrl: z.string().nullable().default(null),
        contactType: z
          .enum(["hr_email", "careers_email", "recruiter_profile", "contact_page"])
          .default("contact_page"),
        sourceUrl: z.string(),
      })
    )
    .default([]),
});

export type AIAnalyzeCompanyOutput = z.infer<typeof aiAnalyzeCompanyOutputSchema>;
export type AIAnalyzeJobOutput = z.infer<typeof aiAnalyzeJobOutputSchema>;
export type AIMatchResumeOutput = z.infer<typeof aiMatchResumeOutputSchema>;
export type AIGenerateEmailOutput = z.infer<typeof aiGenerateEmailOutputSchema>;
export type AIScoreOpportunityOutput = z.infer<typeof aiScoreOpportunityOutputSchema>;
export type AIStructureSearchResultsOutput = z.infer<
  typeof aiStructureSearchResultsOutputSchema
>;
