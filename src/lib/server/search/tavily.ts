import type { RawWebHit, SearchProvider } from "./types";

export class TavilySearchProvider implements SearchProvider {
  readonly id = "tavily" as const;

  isConfigured(): boolean {
    return Boolean(process.env.TAVILY_API_KEY?.trim());
  }

  async testConnection() {
    const start = Date.now();
    const apiKey = process.env.TAVILY_API_KEY?.trim();
    if (!apiKey) {
      return {
        ok: false,
        latencyMs: 0,
        error: "TAVILY_API_KEY is not set in .env.local",
      };
    }

    try {
      const res = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: apiKey,
          query: "software engineer careers",
          max_results: 1,
          search_depth: "basic",
        }),
        signal: AbortSignal.timeout(15_000),
      });
      const latencyMs = Date.now() - start;
      if (!res.ok) {
        const text = await res.text().catch(() => res.statusText);
        return { ok: false, latencyMs, error: `HTTP ${res.status}: ${text.slice(0, 200)}` };
      }
      return { ok: true, latencyMs };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        error: err instanceof Error ? err.message : "Failed to reach Tavily API",
      };
    }
  }

  async search(
    query: string,
    options?: { maxResults?: number; days?: number }
  ): Promise<RawWebHit[]> {
    const apiKey = process.env.TAVILY_API_KEY?.trim();
    if (!apiKey) {
      throw new Error("TAVILY_API_KEY is not configured in server environment.");
    }

    const body: Record<string, unknown> = {
      api_key: apiKey,
      query,
      max_results: Math.min(options?.maxResults ?? 8, 15),
      search_depth: "advanced",
      include_raw_content: false,
    };
    if (options?.days && options.days > 0) {
      body.days = options.days;
    }

    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(`Tavily search failed (${res.status}): ${errText.slice(0, 240)}`);
    }

    const data = (await res.json()) as {
      results?: Array<{
        url?: string;
        title?: string;
        content?: string;
        score?: number;
        published_date?: string;
      }>;
    };

    return (data.results ?? [])
      .filter((r) => Boolean(r.url))
      .map((r) => ({
        url: r.url!,
        title: r.title ?? r.url!,
        content: r.content ?? "",
        score: r.score,
        publishedDate: r.published_date,
      }));
  }
}
