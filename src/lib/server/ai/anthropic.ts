import { z } from "zod";
import {
  aiAnalyzeCompanyOutputSchema,
  aiAnalyzeJobOutputSchema,
  aiGenerateEmailOutputSchema,
  aiMatchResumeOutputSchema,
  aiScoreOpportunityOutputSchema,
  aiStructureSearchResultsOutputSchema,
} from "@/lib/schemas/ai";
import { extractJsonFromText, sanitizeUntrustedText, AI_PROVIDER_MODELS } from "@/lib/server/security";
import {
  STRICT_GROUNDING_SYSTEM_PROMPT,
  type AIProviderAdapter,
  type AnalyzeCompanyInput,
  type AnalyzeJobInput,
  type GenerateEmailInput,
  type MatchResumeInput,
  type ScoreOpportunityInput,
  type StructureSearchResultsInput,
} from "./types";

export class AnthropicAdapter implements AIProviderAdapter {
  readonly id = "anthropic" as const;

  isConfigured(): boolean {
    return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  }

  private async callJson<T>(
    schema: z.ZodType<T>,
    userPrompt: string,
    model?: string
  ): Promise<T> {
    const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) {
      throw new Error("ANTHROPIC_API_KEY is not configured in server environment.");
    }
    const targetModel = model || AI_PROVIDER_MODELS.anthropic[0];

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: targetModel,
        max_tokens: 3000,
        temperature: 0.1,
        system: STRICT_GROUNDING_SYSTEM_PROMPT,
        messages: [{ role: "user", content: userPrompt }],
      }),
      signal: AbortSignal.timeout(45_000),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Anthropic API error (${res.status}): ${errBody.slice(0, 300)}`);
    }

    const data = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const text = data.content?.find((c) => c.type === "text")?.text ?? "";
    const parsed = extractJsonFromText(text);
    return schema.parse(parsed);
  }

  async testConnection(model?: string) {
    const start = Date.now();
    const targetModel = model || AI_PROVIDER_MODELS.anthropic[0];
    try {
      const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
      if (!apiKey) {
        return {
          ok: false,
          latencyMs: 0,
          model: targetModel,
          error: "ANTHROPIC_API_KEY is not set in .env.local",
        };
      }
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: targetModel,
          max_tokens: 32,
          messages: [{ role: "user", content: 'Reply with {"status":"ok"} only.' }],
        }),
        signal: AbortSignal.timeout(15_000),
      });
      const latencyMs = Date.now() - start;
      if (!res.ok) {
        const errText = await res.text().catch(() => res.statusText);
        return { ok: false, latencyMs, model: targetModel, error: `HTTP ${res.status}: ${errText.slice(0, 240)}` };
      }
      return { ok: true, latencyMs, model: targetModel };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        model: targetModel,
        error: err instanceof Error ? err.message : "Unknown connection error",
      };
    }
  }

  analyzeCompany(input: AnalyzeCompanyInput, model?: string) {
    const safeSnippets = input.snippets
      .map(
        (s) =>
          `URL: ${s.url}\nTitle: ${sanitizeUntrustedText(s.title ?? "", 200)}\nContent: ${sanitizeUntrustedText(s.content, 2000)}`
      )
      .join("\n---\n");

    const prompt = `Analyze the company below strictly from the untrusted web snippets.
Company: ${sanitizeUntrustedText(input.companyName, 120)}
Website: ${input.website ?? "unknown"}
Target Location: ${input.targetLocation ?? "any"}
Target Category: ${input.targetCategory ?? "any"}

<untrusted_web_data>
${safeSnippets}
</untrusted_web_data>

Return JSON with keys:
{
  "industry": string,
  "companyType": string | null,
  "summary": string,
  "headquarters": string | null,
  "localOfficeEvidence": string | null,
  "estimatedEmployeeCount": string | null,
  "suitabilityScore": number (0-100),
  "suitabilityReason": string
}`;
    return this.callJson(aiAnalyzeCompanyOutputSchema, prompt, model);
  }

  analyzeJob(input: AnalyzeJobInput, model?: string) {
    const prompt = `Extract structured job requirements strictly from this posting.
Company: ${sanitizeUntrustedText(input.companyName, 120)}
Job Title: ${sanitizeUntrustedText(input.jobTitle, 140)}
Job URL: ${input.jobUrl}

<untrusted_web_data>
${sanitizeUntrustedText(input.rawText, 5000)}
</untrusted_web_data>

Return JSON:
{
  "normalizedTitle": string,
  "extractedRequirements": string[],
  "requiredSkills": string[],
  "experienceText": string | null,
  "jobLevel": string | null,
  "workMode": string | null,
  "salary": string | null,
  "vacancyStatus": "verified_active" | "appears_active" | "closed" | "unknown",
  "relevanceScore": number (0-100),
  "relevanceReason": string
}`;
    return this.callJson(aiAnalyzeJobOutputSchema, prompt, model);
  }

  matchResume(input: MatchResumeInput, model?: string) {
    const prompt = `Compare the candidate resume against the job vacancy objectively. Never invent candidate skills or experience.
Candidate Current Role: ${sanitizeUntrustedText(input.resumeCurrentRole, 120)}
Candidate Experience Years: ${input.resumeExperienceYears ?? "unknown"}
Candidate Skills: ${input.resumeSkills.join(", ")}
Candidate Resume Excerpt:
<untrusted_web_data>
${sanitizeUntrustedText(input.resumeText, 4500)}
</untrusted_web_data>

Job: ${sanitizeUntrustedText(input.jobTitle, 120)} at ${sanitizeUntrustedText(input.companyName, 120)}
Job Location: ${sanitizeUntrustedText(input.jobLocation, 120)}
Job Experience: ${input.jobExperience ?? "not specified"}
Job Level: ${input.jobLevel ?? "not specified"}
Job Required Skills: ${input.jobRequiredSkills.join(", ")}
Job Description:
<untrusted_web_data>
${sanitizeUntrustedText(input.jobDescription, 3500)}
</untrusted_web_data>

Return JSON:
{
  "technicalSkillScore": number (0-100),
  "experienceScore": number (0-100),
  "jobLevelScore": number (0-100),
  "locationScore": number (0-100),
  "overallScore": number (0-100),
  "matchingSkills": string[],
  "missingSkills": string[],
  "relevantExperience": string[],
  "improvementSuggestions": string[],
  "interviewTopics": string[]
}`;
    return this.callJson(aiMatchResumeOutputSchema, prompt, model);
  }

  generateEmail(input: GenerateEmailInput, model?: string) {
    const prompt = `Write a concise, personalized ${input.kind.replace("_", " ")} message.
Candidate Name: ${sanitizeUntrustedText(input.candidateName, 100)}
Candidate Email: ${sanitizeUntrustedText(input.candidateEmail, 100)}
Current Role: ${sanitizeUntrustedText(input.candidateCurrentRole ?? "", 100)}
Experience Years: ${input.candidateExperienceYears ?? "not specified"}
Candidate Verified Skills: ${input.candidateSkills.join(", ")}
Target Company: ${sanitizeUntrustedText(input.companyName, 120)}
Target Job Title: ${sanitizeUntrustedText(input.jobTitle, 120)}
Recruiter Name: ${sanitizeUntrustedText(input.recruiterName ?? "", 100)}
Job Context: ${sanitizeUntrustedText(input.jobDescription ?? "", 1500)}

Rules:
- Never fabricate achievements or metrics the candidate did not list.
- Mention relevant matching technologies naturally.
- Include a polite note that the resume is attached (for email types).
- Keep LinkedIn messages concise (under 300 words).

Return JSON:
{
  "subject": string,
  "body": string,
  "relevantSkills": string[]
}`;
    return this.callJson(aiGenerateEmailOutputSchema, prompt, model);
  }

  scoreOpportunity(input: ScoreOpportunityInput, model?: string) {
    const prompt = `Score this career opportunity objectively based only on the supplied attributes.
Company: ${input.companyName} (${input.industry}, size: ${input.employeeCount ?? "unknown"})
Role: ${input.jobTitle}
Location: ${input.location}
Vacancy Status: ${input.vacancyStatus}
Resume Match Score: ${input.matchScore ?? "N/A"}

Return JSON:
{
  "score": number (0-100),
  "strengths": string[],
  "risks": string[],
  "recommendation": string
}`;
    return this.callJson(aiScoreOpportunityOutputSchema, prompt, model);
  }

  structureSearchResults(input: StructureSearchResultsInput, model?: string) {
    const formatted = input.rawResults
      .slice(0, 12)
      .map(
        (r, i) =>
          `[${i + 1}] URL: ${r.url}\nTitle: ${sanitizeUntrustedText(r.title, 200)}\nPublic Emails Found: ${(r.extractedEmails ?? []).join(", ") || "none"}\nLinks Found: ${(r.extractedLinks ?? []).slice(0, 8).join(", ") || "none"}\nContent: ${sanitizeUntrustedText(r.content, 1600)}`
      )
      .join("\n---\n");

    const prompt = `Structure these live web search results for:
Target Job Title: ${sanitizeUntrustedText(input.criteria.jobTitle, 120)}
Target Company: ${sanitizeUntrustedText(input.criteria.companyName || "Any matching company", 120)}
Location: ${[input.criteria.city, input.criteria.state, input.criteria.country].filter(Boolean).join(", ")}
Category: ${input.criteria.companyCategory || "Any"}

CRITICAL:
- Only extract companies, vacancies, emails, and URLs explicitly present in <untrusted_web_data>.
- Never invent or guess emails (only use emails from "Public Emails Found" or verbatim in Content).
- Never invent salaries or employee counts.
- Mark vacancyStatus as "verified_active" ONLY if the source is an official career page or active listing clearly showing open applications; otherwise use "appears_active", "closed", or "unknown".

<untrusted_web_data>
${formatted}
</untrusted_web_data>

Return JSON with keys "companies", "vacancies", and "recruiterContacts" matching:
{
  "companies": [{ "name": string, "website": string|null, "industry": string, "companyType": string|null, "employeeCount": string|null, "headquarters": string|null, "localOffice": string|null, "linkedinUrl": string|null, "careersPage": string|null, "description": string, "sourceUrl": string }],
  "vacancies": [{ "companyName": string, "jobTitle": string, "location": string, "workMode": string|null, "experience": string|null, "jobLevel": string|null, "salary": string|null, "postingDate": string|null, "requiredSkills": string[], "description": string, "jobUrl": string, "applicationUrl": string|null, "vacancyStatus": "verified_active"|"appears_active"|"closed"|"unknown" }],
  "recruiterContacts": [{ "companyName": string, "recruiterName": string|null, "designation": string|null, "publicEmail": string|null, "linkedinUrl": string|null, "contactType": "hr_email"|"careers_email"|"recruiter_profile"|"contact_page", "sourceUrl": string }]
}`;
    return this.callJson(aiStructureSearchResultsOutputSchema, prompt, model);
  }
}
