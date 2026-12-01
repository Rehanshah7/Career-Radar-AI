import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdapter } from "@/lib/server/ai/orchestrator";
import { TavilySearchProvider } from "@/lib/server/search/tavily";
import { checkRateLimit } from "@/lib/server/security";

const testRequestSchema = z.object({
  provider: z.enum(["anthropic", "openai", "gemini", "tavily", "manual"]),
  model: z.string().trim().max(100).optional(),
});

export async function POST(req: NextRequest) {
  const rl = checkRateLimit("providers:test", 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded. Please wait a moment before retrying." },
      { status: 429 }
    );
  }

  try {
    const json = await req.json();
    const parsed = testRequestSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid test request payload." },
        { status: 400 }
      );
    }

    const { provider, model } = parsed.data;
    if (provider === "tavily") {
      const tavily = new TavilySearchProvider();
      const result = await tavily.testConnection();
      return NextResponse.json({ provider, ...result });
    }

    const adapter = getAdapter(provider);
    const result = await adapter.testConnection(model);
    return NextResponse.json({ provider, ...result });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to run connection test",
      },
      { status: 500 }
    );
  }
}
