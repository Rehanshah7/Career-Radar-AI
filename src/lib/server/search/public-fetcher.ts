import { sanitizeUntrustedText, validateSafeHttpUrl } from "@/lib/server/security";
import type { FetchedPublicPage } from "./types";

const EMAIL_REGEX = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;

const IGNORED_EMAIL_PATTERNS = [
  /example\.com$/i,
  /domain\.com$/i,
  /sentry\.io$/i,
  /wixpress\.com$/i,
  /w3\.org$/i,
  /schema\.org$/i,
  /\.(png|jpg|jpeg|gif|svg|webp)$/i,
];

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function stripHtmlToText(html: string): string {
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  const textOnly = withoutScripts.replace(/<[^>]+>/g, " ");
  return sanitizeUntrustedText(decodeHtmlEntities(textOnly), 8000);
}

export async function fetchPublicPage(rawUrl: string): Promise<FetchedPublicPage> {
  const fetchedAt = new Date().toISOString();
  const validUrl = validateSafeHttpUrl(rawUrl);
  if (!validUrl) {
    return {
      url: rawUrl,
      finalUrl: rawUrl,
      ok: false,
      status: 400,
      blocked: false,
      error: "Invalid or disallowed URL (must be a public http/https URL).",
      title: "",
      description: "",
      textContent: "",
      emails: [],
      linkedinCompanyUrls: [],
      linkedinProfileUrls: [],
      careerLinks: [],
      fetchedAt,
    };
  }

  try {
    const res = await fetch(validUrl.toString(), {
      method: "GET",
      headers: {
        "User-Agent": "CareerRadarAI-PublicResearch/1.0 (+https://localhost)",
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(10_000),
    });

    if (res.status === 401 || res.status === 403 || res.status === 429) {
      return {
        url: rawUrl,
        finalUrl: res.url || rawUrl,
        ok: false,
        status: res.status,
        blocked: true,
        error: `Access declined by site (HTTP ${res.status}). Respecting site access policy.`,
        title: "",
        description: "",
        textContent: "",
        emails: [],
        linkedinCompanyUrls: [],
        linkedinProfileUrls: [],
        careerLinks: [],
        fetchedAt,
      };
    }

    if (!res.ok) {
      return {
        url: rawUrl,
        finalUrl: res.url || rawUrl,
        ok: false,
        status: res.status,
        blocked: false,
        error: `HTTP ${res.status} ${res.statusText}`,
        title: "",
        description: "",
        textContent: "",
        emails: [],
        linkedinCompanyUrls: [],
        linkedinProfileUrls: [],
        careerLinks: [],
        fetchedAt,
      };
    }

    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.includes("text/html") && !contentType.includes("text/plain")) {
      return {
        url: rawUrl,
        finalUrl: res.url || rawUrl,
        ok: false,
        status: res.status,
        blocked: false,
        error: `Unsupported content type: ${contentType}`,
        title: "",
        description: "",
        textContent: "",
        emails: [],
        linkedinCompanyUrls: [],
        linkedinProfileUrls: [],
        careerLinks: [],
        fetchedAt,
      };
    }

    const html = (await res.text()).slice(0, 250_000);

    // Check for obvious login/captcha walls without bypassing
    const lowerHtml = html.toLowerCase();
    if (
      lowerHtml.includes("cf-turnstile") ||
      lowerHtml.includes("g-recaptcha") ||
      lowerHtml.includes("verify you are human")
    ) {
      return {
        url: rawUrl,
        finalUrl: res.url || rawUrl,
        ok: false,
        status: res.status,
        blocked: true,
        error: "Page is protected by an anti-bot or verification gate. Not scraped.",
        title: "",
        description: "",
        textContent: "",
        emails: [],
        linkedinCompanyUrls: [],
        linkedinProfileUrls: [],
        careerLinks: [],
        fetchedAt,
      };
    }

    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? sanitizeUntrustedText(decodeHtmlEntities(titleMatch[1]), 220) : "";

    const metaDescMatch =
      html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["']/i) ??
      html.match(/<meta[^>]+content=["']([\s\S]*?)["'][^>]+name=["']description["']/i);
    const description = metaDescMatch
      ? sanitizeUntrustedText(decodeHtmlEntities(metaDescMatch[1]), 400)
      : "";

    const textContent = stripHtmlToText(html);

    // Extract publicly visible email addresses
    const rawEmails = html.match(EMAIL_REGEX) ?? [];
    const emails = Array.from(
      new Set(
        rawEmails
          .map((e) => e.toLowerCase().trim())
          .filter((e) => !IGNORED_EMAIL_PATTERNS.some((rx) => rx.test(e)))
      )
    ).slice(0, 10);

    // Extract links
    const hrefMatches = Array.from(html.matchAll(/href=["']([^"']+)["']/gi)).map((m) => m[1]);
    const resolvedLinks: string[] = [];
    const base = new URL(res.url || validUrl.toString());
    for (const href of hrefMatches) {
      try {
        const resolved = new URL(href, base).toString();
        if (resolved.startsWith("http")) resolvedLinks.push(resolved);
      } catch {
        // ignore invalid href
      }
    }

    const linkedinCompanyUrls = Array.from(
      new Set(resolvedLinks.filter((l) => /linkedin\.com\/company\//i.test(l)))
    ).slice(0, 5);

    const linkedinProfileUrls = Array.from(
      new Set(resolvedLinks.filter((l) => /linkedin\.com\/in\//i.test(l)))
    ).slice(0, 5);

    const careerLinks = Array.from(
      new Set(
        resolvedLinks.filter(
          (l) =>
            /career|jobs|join-us|openings|hiring|work-with-us/i.test(l) &&
            !l.includes("linkedin.com")
        )
      )
    ).slice(0, 8);

    return {
      url: rawUrl,
      finalUrl: res.url || rawUrl,
      ok: true,
      status: res.status,
      blocked: false,
      title,
      description,
      textContent,
      emails,
      linkedinCompanyUrls,
      linkedinProfileUrls,
      careerLinks,
      fetchedAt,
    };
  } catch (err) {
    return {
      url: rawUrl,
      finalUrl: rawUrl,
      ok: false,
      status: 0,
      blocked: false,
      error: err instanceof Error ? err.message : "Failed to fetch URL",
      title: "",
      description: "",
      textContent: "",
      emails: [],
      linkedinCompanyUrls: [],
      linkedinProfileUrls: [],
      careerLinks: [],
      fetchedAt,
    };
  }
}
