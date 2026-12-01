import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { jobSearchSchema } from "@/lib/schemas/search";
import { runDiscoveryPipeline } from "@/lib/server/search/discovery";
import { checkRateLimit } from "@/lib/server/security";

const discoverBodySchema = z.object({
  criteria: jobSearchSchema,
  aiConfig: z
    .object({
      activeProvider: z.enum(["anthropic", "openai", "gemini", "manual"]).default("gemini"),
      fallbackProvider: z.enum(["anthropic", "openai", "gemini", "manual", "none"]).default("none"),
      models: z
        .object({
          anthropic: z.string().optional(),
          openai: z.string().optional(),
          gemini: z.string().optional(),
        })
        .optional(),
    })
    .default({ activeProvider: "gemini", fallbackProvider: "none" }),
});

export async function POST(req: NextRequest) {
  const rl = checkRateLimit("search:discover", 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many search requests. Please wait a minute before running another search." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = discoverBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Search validation failed",
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      { status: 400 }
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => {
        controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
      };

      try {
        await runDiscoveryPipeline(
          parsed.data.criteria,
          parsed.data.aiConfig,
          (event) => send(event)
        );
      } catch (err) {
        send({
          type: "error",
          error: err instanceof Error ? err.message : "Discovery pipeline encountered an error",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new NextResponse(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
