import type { AIProviderId } from "@/types/domain";
import { AnthropicAdapter } from "./anthropic";
import { GeminiAdapter } from "./gemini";
import { ManualFallbackAdapter } from "./manual";
import { OpenAIAdapter } from "./openai";
import type { AIProviderAdapter } from "./types";

const adapters: Record<AIProviderId, AIProviderAdapter> = {
  anthropic: new AnthropicAdapter(),
  openai: new OpenAIAdapter(),
  gemini: new GeminiAdapter(),
  manual: new ManualFallbackAdapter(),
};

export function getAdapter(providerId: AIProviderId): AIProviderAdapter {
  return adapters[providerId] ?? adapters.manual;
}

export interface ExecuteWithFallbackOptions {
  primaryProvider: AIProviderId;
  fallbackProvider?: AIProviderId | "none";
  models?: Partial<Record<Exclude<AIProviderId, "manual">, string>>;
}

export async function runWithAIProvider<T>(
  options: ExecuteWithFallbackOptions,
  fn: (adapter: AIProviderAdapter, model?: string) => Promise<T>
): Promise<{
  result: T;
  providerUsed: AIProviderId;
  providersCalled: AIProviderId[];
  fallbackTriggered: boolean;
  warnings: string[];
}> {
  const warnings: string[] = [];
  const providersCalled: AIProviderId[] = [];
  const primary = getAdapter(options.primaryProvider);

  const getModelFor = (id: AIProviderId) =>
    id === "manual" ? undefined : options.models?.[id];

  // If primary is manual, run deterministic non-AI adapter directly (0 AI credits)
  if (options.primaryProvider === "manual") {
    providersCalled.push("manual");
    const result = await fn(adapters.manual);
    return {
      result,
      providerUsed: "manual",
      providersCalled,
      fallbackTriggered: false,
      warnings,
    };
  }

  // Call ONLY the selected primary AI provider
  if (primary.isConfigured()) {
    try {
      providersCalled.push(primary.id);
      const result = await fn(primary, getModelFor(primary.id));
      return {
        result,
        providerUsed: primary.id,
        providersCalled,
        fallbackTriggered: false,
        warnings,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Primary AI provider failed";
      if (!options.fallbackProvider || options.fallbackProvider === "none") {
        throw new Error(`${primary.id} failed (strict single-provider mode): ${msg}`);
      }
      warnings.push(`${primary.id} failed: ${msg}`);
    }
  } else {
    const missingMsg = `${options.primaryProvider} API key is not configured in .env.local.`;
    if (!options.fallbackProvider || options.fallbackProvider === "none") {
      throw new Error(
        `${missingMsg} Configure it in .env.local or switch to Manual / another provider in Settings.`
      );
    }
    warnings.push(missingMsg);
  }

  // Only reach here if user explicitly enabled a fallback provider
  if (
    options.fallbackProvider === "manual"
  ) {
    providersCalled.push("manual");
    warnings.push("Used deterministic non-AI fallback after primary provider error.");
    const result = await fn(adapters.manual);
    return {
      result,
      providerUsed: "manual",
      providersCalled,
      fallbackTriggered: true,
      warnings,
    };
  }

  if (
    options.fallbackProvider &&
    options.fallbackProvider !== options.primaryProvider
  ) {
    const fb = getAdapter(options.fallbackProvider);
    if (fb.isConfigured()) {
      providersCalled.push(fb.id);
      const result = await fn(fb, getModelFor(fb.id));
      return {
        result,
        providerUsed: fb.id,
        providersCalled,
        fallbackTriggered: true,
        warnings,
      };
    }
    throw new Error(
      `Fallback provider ${options.fallbackProvider} is not configured in .env.local.`
    );
  }

  throw new Error(warnings.join(" ") || "No AI provider available for this task.");
}
