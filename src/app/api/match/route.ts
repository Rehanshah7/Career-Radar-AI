import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { calculateTransparentMatch } from "@/lib/matching";
import { runWithAIProvider } from "@/lib/server/ai/orchestrator";
import { checkRateLimit } from "@/lib/server/security";

const matchRequestSchema = z.object({
  jobId: z.string().min(1),
  resumeId: z.string().min(1),
  resumeText: z.string().min(1),
  resumeSkills: z.array(z.string()).default([]),
  resumeExperienceYears: z.number().nullable().default(null),
  resumeCurrentRole: z.string().default(""),
  jobTitle: z.string().min(1),
  companyName: z.string().min(1),
  jobDescription: z.string().default(""),
  jobRequiredSkills: z.array(z.string()).default([]),
  jobExperience: z.string().nullable().optional(),
  jobLevel: z.string().nullable().optional(),
  jobLocation: z.string().default(""),
  preferredLocations: z.array(z.string()).optional(),
  useAI: z.boolean().default(false),
  resumeConsent: z.boolean().default(false),
  aiConfig: z
    .object({
      activeProvider: z.enum(["anthropic", "openai", "gemini", "manual"]).default("manual"),
      fallbackProvider: z.enum(["anthropic", "openai", "gemini", "manual", "none"]).default("none"),
      models: z
        .object({
          anthropic: z.string().optional(),
          openai: z.string().optional(),
          gemini: z.string().optional(),
        })
        .optional(),
    })
    .optional(),
});

export async function POST(req: NextRequest) {
  const rl = checkRateLimit("match:resume", 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many match requests." }, { status: 429 });
  }

  try {
    const body = await req.json();
    const parsed = matchRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid match request", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const deterministic = calculateTransparentMatch({
      jobId: input.jobId,
      resumeId: input.resumeId,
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
      preferredLocations: input.preferredLocations,
    });

    if (!input.useAI || !input.aiConfig || input.aiConfig.activeProvider === "manual") {
      return NextResponse.json({ match: deterministic, warnings: [] });
    }

    if (!input.resumeConsent) {
      return NextResponse.json({
        match: deterministic,
        warnings: [
          "Returned transparent local scoring because external AI resume transmission consent is disabled.",
        ],
      });
    }

    const aiRun = await runWithAIProvider(
      {
        primaryProvider: input.aiConfig.activeProvider,
        fallbackProvider: input.aiConfig.fallbackProvider,
        models: input.aiConfig.models,
      },
      (adapter, model) =>
        adapter.matchResume(
          {
            resumeText: input.resumeText,
            resumeSkills: input.resumeSkills,
            resumeExperienceYears: input.resumeExperienceYears,
            resumeCurrentRole: input.resumeCurrentRole,
            jobTitle: input.jobTitle,
            companyName: input.companyName,
            jobDescription: input.jobDescription,
            jobRequiredSkills: input.jobRequiredSkills,
            jobExperience: input.jobExperience,
            jobLevel: input.jobLevel,
            jobLocation: input.jobLocation,
            candidatePreferredLocations: input.preferredLocations,
          },
          model
        )
    );

    return NextResponse.json({
      match: {
        ...deterministic,
        ...aiRun.result,
        scoringFormula:
          "AI-evaluated rubric + transparent weights: Skills (50%), Experience (25%), Job Level (15%), Location (10%)",
        analyzedBy: aiRun.providerUsed,
        analyzedAt: new Date().toISOString(),
      },
      warnings: aiRun.warnings,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Matching failed" },
      { status: 500 }
    );
  }
}
