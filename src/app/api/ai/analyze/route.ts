import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runWithAIProvider } from "@/lib/server/ai/orchestrator";
import { checkRateLimit } from "@/lib/server/security";

const aiConfigSchema = z.object({
  activeProvider: z.enum(["anthropic", "openai", "gemini", "manual"]).default("gemini"),
  fallbackProvider: z.enum(["anthropic", "openai", "gemini", "manual", "none"]).default("none"),
  models: z
    .object({
      anthropic: z.string().optional(),
      openai: z.string().optional(),
      gemini: z.string().optional(),
    })
    .optional(),
});

const analyzeRequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("analyzeCompany"),
    aiConfig: aiConfigSchema,
    payload: z.object({
      companyName: z.string().min(1),
      website: z.string().nullable().optional(),
      snippets: z.array(
        z.object({
          url: z.string(),
          title: z.string().optional(),
          content: z.string(),
        })
      ),
      targetLocation: z.string().optional(),
      targetCategory: z.string().optional(),
    }),
  }),
  z.object({
    action: z.literal("analyzeJob"),
    aiConfig: aiConfigSchema,
    payload: z.object({
      companyName: z.string().min(1),
      jobTitle: z.string().min(1),
      jobUrl: z.string(),
      rawText: z.string().min(1),
    }),
  }),
  z.object({
    action: z.literal("matchResume"),
    aiConfig: aiConfigSchema,
    resumeConsent: z.boolean(),
    payload: z.object({
      resumeText: z.string().min(10),
      resumeSkills: z.array(z.string()),
      resumeExperienceYears: z.number().nullable(),
      resumeCurrentRole: z.string(),
      jobTitle: z.string(),
      companyName: z.string(),
      jobDescription: z.string(),
      jobRequiredSkills: z.array(z.string()),
      jobExperience: z.string().nullable().optional(),
      jobLevel: z.string().nullable().optional(),
      jobLocation: z.string(),
      candidatePreferredLocations: z.array(z.string()).optional(),
    }),
  }),
  z.object({
    action: z.literal("generateEmail"),
    aiConfig: aiConfigSchema,
    resumeConsent: z.boolean().optional().default(false),
    payload: z.object({
      kind: z.enum(["job_application", "recruiter_outreach", "linkedin_message", "follow_up"]),
      candidateName: z.string().min(1),
      candidateEmail: z.string().min(1),
      candidateCurrentRole: z.string().optional(),
      candidateExperienceYears: z.number().nullable().optional(),
      candidateSkills: z.array(z.string()),
      companyName: z.string().min(1),
      jobTitle: z.string().min(1),
      jobDescription: z.string().optional(),
      recruiterName: z.string().nullable().optional(),
      recipientEmail: z.string().nullable().optional(),
    }),
  }),
  z.object({
    action: z.literal("scoreOpportunity"),
    aiConfig: aiConfigSchema,
    payload: z.object({
      companyName: z.string(),
      industry: z.string(),
      employeeCount: z.string().nullable().optional(),
      jobTitle: z.string(),
      location: z.string(),
      vacancyStatus: z.string(),
      matchScore: z.number().nullable().optional(),
    }),
  }),
]);

export async function POST(req: NextRequest) {
  const rl = checkRateLimit("ai:analyze", 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit reached for AI requests. Please wait shortly." },
      { status: 429 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = analyzeRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation error", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const reqData = parsed.data;
  const aiCfg = {
    primaryProvider: reqData.aiConfig.activeProvider,
    fallbackProvider: reqData.aiConfig.fallbackProvider,
    models: reqData.aiConfig.models,
  };

  // Enforce explicit user consent before sending resume content to external AI
  if (
    reqData.action === "matchResume" &&
    reqData.aiConfig.activeProvider !== "manual" &&
    !reqData.resumeConsent
  ) {
    return NextResponse.json(
      {
        error:
          "User consent is required before sending resume data to an external AI provider. Enable consent or use local deterministic scoring.",
      },
      { status: 403 }
    );
  }

  try {
    const execution = await runWithAIProvider<unknown>(aiCfg, (adapter, model) => {
      switch (reqData.action) {
        case "analyzeCompany":
          return adapter.analyzeCompany(reqData.payload, model);
        case "analyzeJob":
          return adapter.analyzeJob(reqData.payload, model);
        case "matchResume":
          return adapter.matchResume(reqData.payload, model);
        case "generateEmail":
          return adapter.generateEmail(reqData.payload, model);
        case "scoreOpportunity":
          return adapter.scoreOpportunity(reqData.payload, model);
      }
    });

    return NextResponse.json({
      data: execution.result,
      providerUsed: execution.providerUsed,
      providersCalled: execution.providersCalled,
      fallbackTriggered: execution.fallbackTriggered,
      warnings: execution.warnings,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "AI processing error" },
      { status: 500 }
    );
  }
}
