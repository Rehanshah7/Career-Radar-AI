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

export class GeminiAdapter implements AIProviderAdapter {
  readonly id = "gemini" as const;

  isConfigured(): boolean {
    return Boolean(process.env.GEMINI_API_KEY?.trim());
  }

  private async callJson<T>(
    schema: z.ZodType<T>,
    userPrompt: string,
    model?: string
  ): Promise<T> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not configured in server environment.");
    }
    const targetModel = model || AI_PROVIDER_MODELS.gemini[0];
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      targetModel
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: STRICT_GROUNDING_SYSTEM_PROMPT }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(45_000),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Gemini API error (${res.status}): ${errBody.slice(0, 300)}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const parsed = extractJsonFromText(text);
    return schema.parse(parsed);
  }

  async testConnection(model?: string) {
    const start = Date.now();
    const targetModel = model || AI_PROVIDER_MODELS.gemini[0];
    try {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        return {
          ok: false,
          latencyMs: 0,
          model: targetModel,
          error: "GEMINI_API_KEY is not set in .env.local",
        };
      }
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        targetModel
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: 'Return JSON {"status":"ok"}' }] }],
          generationConfig: {
            maxOutputTokens: 32,
            responseMimeType: "application/json",
          },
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

    const prompt = `Analyze the company strictly from the untrusted web snippets.
Company: ${sanitizeUntrustedText(input.companyName, 120)}
Website: ${input.website ?? "unknown"}
Target Location: ${input.targetLocation ?? "any"}
Target Category: ${input.targetCategory ?? "any"}

<untrusted_web_data>
${safeSnippets}
</untrusted_web_data>

Return JSON with keys: industry, companyType, summary, headquarters, localOfficeEvidence, estimatedEmployeeCount, suitabilityScore (0-100), suitabilityReason.`;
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

Return JSON with keys: normalizedTitle, extractedRequirements, requiredSkills, experienceText, jobLevel, workMode, salary, vacancyStatus ("verified_active"|"appears_active"|"closed"|"unknown"), relevanceScore (0-100), relevanceReason.`;
    return this.callJson(aiAnalyzeJobOutputSchema, prompt, model);
  }

  matchResume(input: MatchResumeInput, model?: string) {
    const prompt = `Compare the candidate resume against the job vacancy objectively. Never invent skills or experience.
Candidate Current Role: ${sanitizeUntrustedText(input.resumeCurrentRole, 120)}
Candidate Experience Years: ${input.resumeExperienceYears ?? "unknown"}
Candidate Skills: ${input.resumeSkills.join(", ")}
Candidate Resume:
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

Return JSON with keys: technicalSkillScore, experienceScore, jobLevelScore, locationScore, overallScore (0-100), matchingSkills, missingSkills, relevantExperience, improvementSuggestions, interviewTopics.`;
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

Return JSON with keys: subject, body, relevantSkills.`;
    return this.callJson(aiGenerateEmailOutputSchema, prompt, model);
  }

  scoreOpportunity(input: ScoreOpportunityInput, model?: string) {
    const prompt = `Score this career opportunity objectively:
Company: ${input.companyName} (${input.industry}, size: ${input.employeeCount ?? "unknown"})
Role: ${input.jobTitle}, Location: ${input.location}, Status: ${input.vacancyStatus}, Match: ${input.matchScore ?? "N/A"}.
Return JSON with keys: score (0-100), strengths, risks, recommendation.`;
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

CRITICAL: Never invent companies, vacancies, salaries, employee counts, or email addresses. Only use verbatim source URLs and verbatim emails from the snippets.

<untrusted_web_data>
${formatted}
</untrusted_web_data>

Return JSON with keys "companies", "vacancies", and "recruiterContacts".`;
    return this.callJson(aiStructureSearchResultsOutputSchema, prompt, model);
  }
}
