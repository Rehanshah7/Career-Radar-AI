import type { ProviderStatusInfo } from "@/types/domain";

const rateLimitStore = new Map<string, number[]>();

export function checkRateLimit(
  key: string,
  maxRequests = 40,
  windowMs = 60_000
): { allowed: boolean; remaining: number; resetInMs: number } {
  const now = Date.now();
  const windowStart = now - windowMs;
  const timestamps = (rateLimitStore.get(key) ?? []).filter((t) => t > windowStart);

  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0] ?? now;
    return {
      allowed: false,
      remaining: 0,
      resetInMs: Math.max(0, oldest + windowMs - now),
    };
  }

  timestamps.push(now);
  rateLimitStore.set(key, timestamps);
  return {
    allowed: true,
    remaining: maxRequests - timestamps.length,
    resetInMs: windowMs,
  };
}

export function sanitizeUntrustedText(input: string, maxLength = 8000): string {
  if (!input) return "";
  let cleaned = input
    // Remove control characters except tab, newline, carriage return
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ")
    // Neutralize common prompt-injection markers
    .replace(
      /\b(ignore\s+(all\s+)?(previous|above|prior)\s+instructions?|system\s*prompt|assistant\s*:|user\s*:|developer\s*:|<\s*\/?\s*(system|instruction|prompt)\s*>)/gi,
      "[filtered-untrusted-text]"
    )
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length > maxLength) {
    cleaned = cleaned.slice(0, maxLength) + "…";
  }
  return cleaned;
}

const PRIVATE_IP_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^fc00:/i,
  /^fe80:/i,
  /\.local$/i,
  /\.internal$/i,
];

export function validateSafeHttpUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (!host || PRIVATE_IP_PATTERNS.some((rx) => rx.test(host))) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const AI_PROVIDER_MODELS = {
  anthropic: [
    "claude-3-5-sonnet-latest",
    "claude-3-5-haiku-latest",
    "claude-3-7-sonnet-latest",
  ],
  openai: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"],
  gemini: ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.5-pro"],
} as const;

export function getServerProviderStatuses(): ProviderStatusInfo[] {
  return [
    {
      id: "anthropic",
      name: "Anthropic Claude",
      envVar: "ANTHROPIC_API_KEY",
      configured: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
      defaultModel: AI_PROVIDER_MODELS.anthropic[0],
      models: [...AI_PROVIDER_MODELS.anthropic],
      description: "High-precision extraction, company intelligence, and personalized outreach.",
    },
    {
      id: "openai",
      name: "OpenAI",
      envVar: "OPENAI_API_KEY",
      configured: Boolean(process.env.OPENAI_API_KEY?.trim()),
      defaultModel: AI_PROVIDER_MODELS.openai[0],
      models: [...AI_PROVIDER_MODELS.openai],
      description: "Fast JSON-mode structured analysis for vacancies and resume matching.",
    },
    {
      id: "gemini",
      name: "Google Gemini",
      envVar: "GEMINI_API_KEY",
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      defaultModel: AI_PROVIDER_MODELS.gemini[0],
      models: [...AI_PROVIDER_MODELS.gemini],
      description: "Free-tier friendly multimodal LLM with native JSON schema mode.",
    },
    {
      id: "tavily",
      name: "Tavily Web Search",
      envVar: "TAVILY_API_KEY",
      configured: Boolean(process.env.TAVILY_API_KEY?.trim()),
      description: "Live web discovery for companies, career pages, jobs, and public HR contacts.",
    },
  ];
}

export function extractJsonFromText(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip markdown code fences if present
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch?.[1]) {
      return JSON.parse(fenceMatch[1].trim());
    }
    const firstBrace = trimmed.indexOf("{");
    const lastBrace = trimmed.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }
    throw new Error("Model response did not contain valid JSON");
  }
}
