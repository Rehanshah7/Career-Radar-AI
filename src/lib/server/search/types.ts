export interface RawWebHit {
  url: string;
  title: string;
  content: string;
  score?: number;
  publishedDate?: string;
}

export interface FetchedPublicPage {
  url: string;
  finalUrl: string;
  ok: boolean;
  status: number;
  blocked: boolean;
  error?: string;
  title: string;
  description: string;
  textContent: string;
  emails: string[];
  linkedinCompanyUrls: string[];
  linkedinProfileUrls: string[];
  careerLinks: string[];
  fetchedAt: string;
}

export interface SearchProvider {
  readonly id: "tavily";
  isConfigured(): boolean;
  testConnection(): Promise<{ ok: boolean; latencyMs: number; error?: string }>;
  search(query: string, options?: { maxResults?: number; days?: number }): Promise<RawWebHit[]>;
}
