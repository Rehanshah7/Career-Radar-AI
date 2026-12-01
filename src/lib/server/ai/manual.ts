import { calculateTransparentMatch } from "@/lib/matching";
import type {
  AIProviderAdapter,
  AnalyzeCompanyInput,
  AnalyzeJobInput,
  GenerateEmailInput,
  MatchResumeInput,
  ScoreOpportunityInput,
  StructureSearchResultsInput,
} from "./types";

export class ManualFallbackAdapter implements AIProviderAdapter {
  readonly id = "manual" as const;

  isConfigured(): boolean {
    return true;
  }

  async testConnection() {
    return {
      ok: true,
      latencyMs: 1,
      model: "deterministic-rule-engine",
    };
  }

  async analyzeCompany(input: AnalyzeCompanyInput) {
    const joined = input.snippets.map((s) => `${s.title ?? ""} ${s.content}`).join(" ");
    const empMatch = joined.match(/(\d[\d,]*\s*(?:-|to|\+)?\s*\d*)\s*employees/i);
    return {
      industry: input.targetCategory || "Other",
      companyType: null,
      summary:
        input.snippets[0]?.content?.slice(0, 280) ||
        `Public web records retrieved for ${input.companyName}.`,
      headquarters: null,
      localOfficeEvidence: input.targetLocation
        ? joined.toLowerCase().includes(input.targetLocation.toLowerCase())
          ? `Mention of ${input.targetLocation} found in retrieved snippet`
          : null
        : null,
      estimatedEmployeeCount: empMatch ? empMatch[0] : null,
      suitabilityScore: 60,
      suitabilityReason: "Evaluated with deterministic fallback (no LLM key active).",
    };
  }

  async analyzeJob(input: AnalyzeJobInput) {
    const lower = input.rawText.toLowerCase();
    const vacancyStatus = lower.includes("no longer accepting") || lower.includes("closed")
      ? ("closed" as const)
      : lower.includes("apply")
        ? ("appears_active" as const)
        : ("unknown" as const);

    const expMatch = input.rawText.match(/(\d+\s*[-–to]+\s*\d+|\d+\+)\s*(?:years?|yrs?)/i);

    return {
      normalizedTitle: input.jobTitle,
      extractedRequirements: [],
      requiredSkills: input.criteria?.requiredSkills ?? [],
      experienceText: expMatch ? expMatch[0] : null,
      jobLevel: input.criteria?.jobLevel || null,
      workMode: lower.includes("remote")
        ? "Remote"
        : lower.includes("hybrid")
          ? "Hybrid"
          : null,
      salary: null,
      vacancyStatus,
      relevanceScore: 65,
      relevanceReason: "Parsed deterministically without external AI.",
    };
  }

  async matchResume(input: MatchResumeInput) {
    const result = calculateTransparentMatch({
      jobId: "preview",
      resumeId: "preview",
      resumeText: input.resumeText,
      resumeSkills: input.resumeSkills,
      resumeExperienceYears: input.resumeExperienceYears,
      resumeCurrentRole: input.resumeCurrentRole,
      jobTitle: input.jobTitle,
      jobDescription: input.jobDescription,
      jobRequiredSkills: input.jobRequiredSkills,
      jobExperience: input.jobExperience,
      jobLevel: input.jobLevel,
      jobLocation: input.jobLocation,
      preferredLocations: input.candidatePreferredLocations,
    });

    return {
      technicalSkillScore: result.technicalSkillScore,
      experienceScore: result.experienceScore,
      jobLevelScore: result.jobLevelScore,
      locationScore: result.locationScore,
      overallScore: result.overallScore,
      matchingSkills: result.matchingSkills,
      missingSkills: result.missingSkills,
      relevantExperience: result.relevantExperience,
      improvementSuggestions: result.improvementSuggestions,
      interviewTopics: result.interviewTopics,
    };
  }

  async generateEmail(input: GenerateEmailInput) {
    const greeting = input.recruiterName ? `Dear ${input.recruiterName},` : "Dear Hiring Team,";
    const skillsText =
      input.candidateSkills.length > 0
        ? input.candidateSkills.slice(0, 6).join(", ")
        : "relevant technical skills";

    if (input.kind === "linkedin_message") {
      return {
        subject: `Connecting regarding ${input.jobTitle} at ${input.companyName}`,
        body: `Hi ${input.recruiterName || "there"},\n\nI came across the ${input.jobTitle} opening at ${input.companyName}. With my background in ${skillsText}, I'd love to connect and learn more about the team's priorities.\n\nBest regards,\n${input.candidateName}`,
        relevantSkills: input.candidateSkills.slice(0, 6),
      };
    }

    if (input.kind === "follow_up") {
      return {
        subject: `Following up: ${input.jobTitle} application — ${input.candidateName}`,
        body: `${greeting}\n\nI hope you are doing well. I wanted to kindly follow up on my application for the ${input.jobTitle} role at ${input.companyName}.\n\nWith experience in ${skillsText}, I remain very enthusiastic about contributing to your team. Please let me know if any additional information from my resume would be helpful.\n\nBest regards,\n${input.candidateName}\n${input.candidateEmail}`,
        relevantSkills: input.candidateSkills.slice(0, 6),
      };
    }

    return {
      subject: `Application for ${input.jobTitle} — ${input.candidateName}`,
      body: `${greeting}\n\nI am writing to express my interest in the ${input.jobTitle} position at ${input.companyName}.\n\nIn my ${input.candidateCurrentRole ? `role as ${input.candidateCurrentRole}` : "recent work"}${input.candidateExperienceYears ? ` (${input.candidateExperienceYears} years of experience)` : ""}, I have worked extensively with ${skillsText}, aligning closely with your team's needs.\n\nI have attached my resume for your review and would welcome the opportunity to discuss how I can contribute to ${input.companyName}.\n\nSincerely,\n${input.candidateName}\n${input.candidateEmail}`,
      relevantSkills: input.candidateSkills.slice(0, 6),
    };
  }

  async scoreOpportunity(input: ScoreOpportunityInput) {
    const base = input.matchScore ?? 60;
    const statusBoost = input.vacancyStatus === "verified_active" ? 10 : 0;
    return {
      score: Math.min(100, base + statusBoost),
      strengths: [
        `Role: ${input.jobTitle} at ${input.companyName}`,
        `Vacancy status: ${input.vacancyStatus}`,
      ],
      risks:
        input.vacancyStatus !== "verified_active"
          ? ["Vacancy status not independently verified from official career portal."]
          : [],
      recommendation: "Review full job posting and verify details before applying.",
    };
  }

  async structureSearchResults(input: StructureSearchResultsInput) {
    const companiesMap = new Map<
      string,
      {
        name: string;
        website: string | null;
        industry: string;
        companyType: string | null;
        employeeCount: string | null;
        headquarters: string | null;
        localOffice: string | null;
        linkedinUrl: string | null;
        careersPage: string | null;
        description: string;
        sourceUrl: string;
      }
    >();

    const vacancies: Array<{
      companyName: string;
      jobTitle: string;
      location: string;
      workMode: string | null;
      experience: string | null;
      jobLevel: string | null;
      salary: string | null;
      postingDate: string | null;
      requiredSkills: string[];
      description: string;
      jobUrl: string;
      applicationUrl: string | null;
      vacancyStatus: "verified_active" | "appears_active" | "closed" | "unknown";
    }> = [];

    const contacts: Array<{
      companyName: string;
      recruiterName: string | null;
      designation: string | null;
      publicEmail: string | null;
      linkedinUrl: string | null;
      contactType: "hr_email" | "careers_email" | "recruiter_profile" | "contact_page";
      sourceUrl: string;
    }> = [];

    for (const r of input.rawResults) {
      let host = "Unknown";
      let origin = "";
      try {
        const u = new URL(r.url);
        host = u.hostname.replace(/^www\./, "");
        origin = u.origin;
      } catch {
        continue;
      }

      const guessedName =
        input.criteria.companyName?.trim() ||
        r.title.split(/[-|–:]/)[0]?.trim() ||
        host.split(".")[0] ||
        host;

      const isJobBoard = /(linkedin\.com|indeed\.com|naukri\.com|foundit\.|glassdoor\.|wellfound\.|lever\.co|greenhouse\.io|ashbyhq\.com)/i.test(
        host
      );
      const linkedinLink = r.extractedLinks?.find((l) => l.includes("linkedin.com/company")) ?? null;
      const careerLink =
        r.extractedLinks?.find((l) => /career|jobs|join-us|openings/i.test(l)) ??
        (/career|jobs/i.test(r.url) ? r.url : null);

      if (!isJobBoard && !companiesMap.has(host)) {
        companiesMap.set(host, {
          name: guessedName.slice(0, 80),
          website: origin,
          industry: input.criteria.companyCategory || "Other",
          companyType: input.criteria.companyType !== "Any" ? input.criteria.companyType : null,
          employeeCount: null,
          headquarters: null,
          localOffice: [input.criteria.city, input.criteria.state, input.criteria.country]
            .filter(Boolean)
            .join(", ") || null,
          linkedinUrl: linkedinLink,
          careersPage: careerLink,
          description: r.content.slice(0, 320),
          sourceUrl: r.url,
        });
      }

      if (/job|career|hiring|developer|engineer|analyst|manager|intern|opening/i.test(`${r.title} ${r.url}`)) {
        vacancies.push({
          companyName: guessedName.slice(0, 80),
          jobTitle: r.title.slice(0, 120) || input.criteria.jobTitle,
          location:
            [input.criteria.city, input.criteria.state, input.criteria.country]
              .filter(Boolean)
              .join(", ") || "See posting",
          workMode: /remote/i.test(r.content)
            ? "Remote"
            : /hybrid/i.test(r.content)
              ? "Hybrid"
              : null,
          experience: null,
          jobLevel: input.criteria.jobLevel || null,
          salary: null,
          postingDate: null,
          requiredSkills: input.criteria.requiredSkills.filter((s) =>
            r.content.toLowerCase().includes(s.toLowerCase())
          ),
          description: r.content.slice(0, 600),
          jobUrl: r.url,
          applicationUrl: r.url,
          vacancyStatus: isJobBoard ? "appears_active" : "unknown",
        });
      }

      for (const email of r.extractedEmails ?? []) {
        contacts.push({
          companyName: guessedName.slice(0, 80),
          recruiterName: null,
          designation: null,
          publicEmail: email,
          linkedinUrl: null,
          contactType: /career/i.test(email) ? "careers_email" : "hr_email",
          sourceUrl: r.url,
        });
      }
    }

    return {
      companies: Array.from(companiesMap.values()),
      vacancies,
      recruiterContacts: contacts,
    };
  }
}
