export type AIProviderId = "anthropic" | "openai" | "gemini" | "manual";

export type AITaskKey =
  | "searchStructuring"
  | "companyAnalysis"
  | "jobAnalysis"
  | "resumeMatching"
  | "emailGeneration";

export type VerificationStatus = "verified" | "partially_verified" | "unverified";

export type VacancyStatus =
  | "verified_active"
  | "appears_active"
  | "closed"
  | "unknown";

export type JobLevel =
  | "Internship"
  | "Fresher"
  | "Junior"
  | "Mid-level"
  | "Senior"
  | "Lead"
  | "Manager"
  | "Director";

export type EmploymentType =
  | "Full-time"
  | "Part-time"
  | "Contract"
  | "Internship";

export type WorkMode = "On-site" | "Hybrid" | "Remote" | "Any";

export type CompanyCategory =
  | "IT / Software"
  | "Accounting / Finance"
  | "Healthcare"
  | "Banking"
  | "Fintech"
  | "Manufacturing"
  | "Consulting"
  | "Education"
  | "Retail"
  | "E-commerce"
  | "Telecommunications"
  | "Other";

export type CompanyType =
  | "Product-based"
  | "Service-based"
  | "MNC"
  | "Startup"
  | "Enterprise"
  | "Any";

export type PostedWithinOption =
  | "24h"
  | "3d"
  | "7d"
  | "15d"
  | "30d"
  | "any";

export type ApplicationStatus =
  | "Interested"
  | "Shortlisted"
  | "Applied"
  | "Recruiter Contacted"
  | "Assessment"
  | "Interview"
  | "Rejected"
  | "Offer";

export type EmailKind =
  | "job_application"
  | "recruiter_outreach"
  | "linkedin_message"
  | "follow_up";

export interface ProviderStatusInfo {
  id: Exclude<AIProviderId, "manual"> | "tavily";
  name: string;
  envVar: string;
  configured: boolean;
  defaultModel?: string;
  models?: string[];
  description: string;
}

export interface AISettingsConfig {
  activeProvider: AIProviderId;
  strictSingleProvider: boolean;
  fallbackProvider: AIProviderId | "none";
  taskProviders?: Partial<Record<AITaskKey, AIProviderId | "default">>;
  models: {
    anthropic: string;
    openai: string;
    gemini: string;
  };
  allowResumeTransmission: boolean;
  preferredSearchMode: "auto" | "tavily" | "manual_urls";
}

export interface JobSearchCriteria {
  // Job details
  jobTitle: string;
  jobDescription?: string;
  requiredSkills: string[];
  minExperience?: number;
  maxExperience?: number;
  jobLevel?: JobLevel | "";
  employmentType?: EmploymentType | "";
  workMode: WorkMode;

  // Company details
  companyName?: string;
  minEmployees?: number;
  maxEmployees?: number;
  companyCategory?: CompanyCategory | "";
  companyType: CompanyType;
  companyWebsite?: string;

  // Location
  country: string;
  state?: string;
  city?: string;
  additionalCities: string[];
  nearbyAreas: boolean;

  // Additional filters
  onlyActiveVacancies: boolean;
  postedWithin: PostedWithinOption;
  minCompanySize?: number;
  maxResults: number;
  includeHrContacts: boolean;
  includeCareerPages: boolean;
  includeResumeMatching: boolean;
  includeEmailGeneration: boolean;

  // Manual URL import mode
  searchMode: "live" | "manual_urls";
  manualUrls: string[];
}

export interface EvidenceSource {
  url: string;
  title?: string;
  fetchedAt: string;
  snippet?: string;
}

export interface CompanyResult {
  id: string;
  name: string;
  domain: string;
  website?: string | null;
  industry: string;
  companyType?: string | null;
  employeeCount?: string | null;
  employeeCountSource?: string | null;
  headquarters?: string | null;
  localOffice?: string | null;
  location: string;
  linkedinUrl?: string | null;
  careersPage?: string | null;
  hiringStatus: "active" | "unknown" | "no_openings";
  verificationStatus: VerificationStatus;
  // Source-verified fields vs AI-generated summary
  sourceDescription?: string | null;
  aiSummary?: string | null;
  suitabilityScore?: number | null;
  suitabilityReason?: string | null;
  publicHrEmail?: string | null;
  hrContactSource?: string | null;
  sources: EvidenceSource[];
  discoveredAt: string;
  searchRunId?: string;
  saved?: boolean;
}

export interface ResumeMatchAnalysis {
  jobId: string;
  resumeId: string;
  overallScore: number;
  technicalSkillScore: number;
  experienceScore: number;
  jobLevelScore: number;
  locationScore: number;
  matchingSkills: string[];
  missingSkills: string[];
  relevantExperience: string[];
  improvementSuggestions: string[];
  interviewTopics: string[];
  scoringFormula: string;
  analyzedBy: AIProviderId;
  analyzedAt: string;
}

export interface JobVacancyResult {
  id: string;
  companyId: string;
  companyName: string;
  jobTitle: string;
  description: string;
  requiredSkills: string[];
  experience?: string | null;
  jobLevel?: string | null;
  employmentType?: string | null;
  workMode?: string | null;
  location: string;
  postingDate?: string | null;
  salary?: string | null;
  jobUrl: string;
  applicationUrl?: string | null;
  vacancyStatus: VacancyStatus;
  verificationStatus: VerificationStatus;
  aiAnalysis?: {
    extractedRequirements: string[];
    relevanceScore: number;
    relevanceReason: string;
    analyzedBy: AIProviderId;
  } | null;
  matchAnalysis?: ResumeMatchAnalysis | null;
  sources: EvidenceSource[];
  discoveredAt: string;
  searchRunId?: string;
  saved?: boolean;
}

export interface RecruiterContactResult {
  id: string;
  companyId: string;
  companyName: string;
  recruiterName?: string | null;
  designation?: string | null;
  publicEmail?: string | null;
  linkedinUrl?: string | null;
  contactType: "hr_email" | "careers_email" | "recruiter_profile" | "contact_page";
  sourceUrl: string;
  verificationStatus: VerificationStatus;
  discoveredAt: string;
  searchRunId?: string;
}

export interface ResumeVersion {
  id: string;
  label: string;
  fileName: string;
  fileType: "pdf" | "docx" | "txt";
  fileSizeBytes: number;
  uploadedAt: string;
  isDefault: boolean;
  rawText: string;
  // Optional small data URL stored only if under safe browser storage threshold
  previewDataUrl?: string | null;
  extracted: {
    name: string;
    email: string;
    phone: string;
    currentRole: string;
    experienceYears: number | null;
    skills: string[];
    education: string[];
    projects: string[];
    summary?: string;
  };
}

export interface EmailTemplateItem {
  id: string;
  companyId?: string;
  companyName: string;
  jobId?: string;
  jobTitle: string;
  kind: EmailKind;
  recipientEmail?: string | null;
  recipientName?: string | null;
  subject: string;
  body: string;
  relevantSkills: string[];
  generatedBy: AIProviderId;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationActivityEntry {
  id: string;
  status: ApplicationStatus;
  note: string;
  timestamp: string;
}

export interface JobApplicationItem {
  id: string;
  companyId?: string;
  companyName: string;
  jobId?: string;
  jobTitle: string;
  jobUrl?: string | null;
  status: ApplicationStatus;
  appliedDate?: string | null;
  followUpDate?: string | null;
  recruiterName?: string | null;
  recruiterEmail?: string | null;
  resumeVersionId?: string | null;
  resumeLabel?: string | null;
  emailTemplateId?: string | null;
  notes: string;
  history: ApplicationActivityEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface SearchRunRecord {
  id: string;
  criteria: JobSearchCriteria;
  createdAt: string;
  completedAt?: string;
  status: "completed" | "partial" | "configuration_required" | "failed";
  providerUsed: AIProviderId;
  searchProviderUsed: "tavily" | "manual_urls" | "none";
  companiesCount: number;
  vacanciesCount: number;
  verifiedVacanciesCount: number;
  contactsCount: number;
  warnings: string[];
  errorMessage?: string;
}
