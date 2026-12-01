import { runWithAIProvider } from "@/lib/server/ai/orchestrator";
import { generateId, safeDomain } from "@/lib/utils";
import type {
  AIProviderId,
  CompanyResult,
  JobSearchCriteria,
  JobVacancyResult,
  RecruiterContactResult,
  VerificationStatus,
} from "@/types/domain";
import { fetchPublicPage } from "./public-fetcher";
import { TavilySearchProvider } from "./tavily";
import type { RawWebHit } from "./types";

export interface DiscoveryProgressEvent {
  type: "stage" | "warning" | "result" | "error";
  stage?: string;
  detail?: string;
  warning?: string;
  error?: string;
  payload?: {
    status: "completed" | "partial" | "configuration_required" | "failed";
    providerUsed: AIProviderId;
    searchProviderUsed: "tavily" | "manual_urls" | "none";
    companies: CompanyResult[];
    vacancies: JobVacancyResult[];
    contacts: RecruiterContactResult[];
    warnings: string[];
  };
}

function postedWithinToDays(opt: JobSearchCriteria["postedWithin"]): number | undefined {
  switch (opt) {
    case "24h":
      return 1;
    case "3d":
      return 3;
    case "7d":
      return 7;
    case "15d":
      return 15;
    case "30d":
      return 30;
    default:
      return undefined;
  }
}

function buildSearchQueries(criteria: JobSearchCriteria): string[] {
  const locations = [
    criteria.city,
    ...criteria.additionalCities,
    criteria.state,
    criteria.country,
  ]
    .filter(Boolean)
    .slice(0, 3)
    .join(" ");

  const skills = criteria.requiredSkills.slice(0, 4).join(" ");
  const category = criteria.companyCategory || "";

  if (criteria.companyName?.trim()) {
    const comp = criteria.companyName.trim();
    const queries = [
      `"${comp}" ${criteria.jobTitle} jobs ${locations}`.trim(),
      `"${comp}" official careers ${locations}`.trim(),
    ];
    if (criteria.includeHrContacts) {
      queries.push(`"${comp}" HR recruiter talent acquisition email ${locations}`.trim());
    }
    return queries;
  }

  const queries = [
    `${criteria.jobTitle} ${skills} ${category} companies hiring ${locations}`.trim(),
    `${criteria.jobTitle} careers openings ${locations} ${criteria.workMode !== "Any" ? criteria.workMode : ""}`.trim(),
  ];
  if (criteria.includeHrContacts) {
    queries.push(`${category || criteria.jobTitle} companies ${locations} HR email careers`.trim());
  }
  return queries;
}

export async function runDiscoveryPipeline(
  criteria: JobSearchCriteria,
  aiConfig: {
    activeProvider: AIProviderId;
    fallbackProvider: AIProviderId | "none";
    models?: Partial<Record<Exclude<AIProviderId, "manual">, string>>;
  },
  emit: (event: DiscoveryProgressEvent) => void
): Promise<void> {
  const warnings: string[] = [];
  const tavily = new TavilySearchProvider();
  const isManualUrlMode =
    criteria.searchMode === "manual_urls" ||
    (!tavily.isConfigured() && criteria.manualUrls.length > 0);

  if (!isManualUrlMode && !tavily.isConfigured()) {
    emit({
      type: "result",
      payload: {
        status: "configuration_required",
        providerUsed: aiConfig.activeProvider,
        searchProviderUsed: "none",
        companies: [],
        vacancies: [],
        contacts: [],
        warnings: [
          "TAVILY_API_KEY is not configured in .env.local. Live web search requires a configured search provider, or switch to Manual URL Import mode to research specific public company/career URLs directly.",
        ],
      },
    });
    return;
  }

  const searchProviderUsed = isManualUrlMode ? "manual_urls" : "tavily";
  const nowIso = new Date().toISOString();
  const rawResultsForAI: Array<{
    url: string;
    title: string;
    content: string;
    extractedEmails: string[];
    extractedLinks: string[];
  }> = [];

  if (isManualUrlMode) {
    emit({
      type: "stage",
      stage: "Fetching supplied public URLs",
      detail: `Inspecting ${criteria.manualUrls.length} public URL(s) respectfully...`,
    });

    for (const url of criteria.manualUrls.slice(0, 12)) {
      const page = await fetchPublicPage(url);
      if (page.ok) {
        rawResultsForAI.push({
          url: page.finalUrl,
          title: page.title || url,
          content: `${page.description}\n${page.textContent}`.trim(),
          extractedEmails: page.emails,
          extractedLinks: [
            ...page.linkedinCompanyUrls,
            ...page.linkedinProfileUrls,
            ...page.careerLinks,
          ],
        });
      } else {
        warnings.push(`${url}: ${page.error || "Could not fetch page"}`);
      }
    }
  } else {
    emit({
      type: "stage",
      stage: "Discovering companies & vacancies via Tavily",
      detail: "Querying live search index with criteria...",
    });

    const queries = buildSearchQueries(criteria);
    const days = postedWithinToDays(criteria.postedWithin);
    const seenUrls = new Set<string>();
    const allHits: RawWebHit[] = [];

    for (const q of queries) {
      try {
        const hits = await tavily.search(q, {
          maxResults: Math.min(criteria.maxResults, 10),
          days,
        });
        for (const h of hits) {
          if (!seenUrls.has(h.url)) {
            seenUrls.add(h.url);
            allHits.push(h);
          }
        }
      } catch (err) {
        warnings.push(
          `Search query failed: ${err instanceof Error ? err.message : "Unknown error"}`
        );
      }
    }

    if (criteria.companyWebsite?.trim()) {
      const siteUrl = criteria.companyWebsite.startsWith("http")
        ? criteria.companyWebsite
        : `https://${criteria.companyWebsite}`;
      if (!seenUrls.has(siteUrl)) {
        allHits.unshift({
          url: siteUrl,
          title: criteria.companyName || siteUrl,
          content: "User-supplied company website",
        });
      }
    }

    emit({
      type: "stage",
      stage: "Verifying public pages & extracting HR contacts",
      detail: `Inspecting top ${Math.min(allHits.length, 8)} public pages for careers & contact info...`,
    });

    // Respectfully inspect top non-blocked public pages (skip known gated job boards to avoid 403 noise)
    const inspectTargets = allHits.slice(0, 8);
    const fetchedPages = await Promise.all(
      inspectTargets.map(async (hit) => {
        const isKnownGated = /(linkedin\.com|indeed\.com|naukri\.com|glassdoor\.com)/i.test(
          hit.url
        );
        if (isKnownGated) {
          return { hit, page: null };
        }
        const page = await fetchPublicPage(hit.url);
        return { hit, page };
      })
    );

    for (const { hit, page } of fetchedPages) {
      if (page && page.ok) {
        rawResultsForAI.push({
          url: page.finalUrl,
          title: page.title || hit.title,
          content: `${hit.content}\n${page.description}\n${page.textContent}`.slice(0, 3200),
          extractedEmails: page.emails,
          extractedLinks: [
            ...page.linkedinCompanyUrls,
            ...page.linkedinProfileUrls,
            ...page.careerLinks,
          ],
        });
      } else {
        if (page?.blocked) {
          warnings.push(`${hit.url}: ${page.error}`);
        }
        rawResultsForAI.push({
          url: hit.url,
          title: hit.title,
          content: hit.content,
          extractedEmails: [],
          extractedLinks: [],
        });
      }
    }
  }

  if (rawResultsForAI.length === 0) {
    emit({
      type: "result",
      payload: {
        status: "partial",
        providerUsed: aiConfig.activeProvider,
        searchProviderUsed,
        companies: [],
        vacancies: [],
        contacts: [],
        warnings: [
          ...warnings,
          "No accessible public pages or search results were retrieved for this query.",
        ],
      },
    });
    return;
  }

  emit({
    type: "stage",
    stage: "Structuring & analyzing with AI",
    detail: `Processing ${rawResultsForAI.length} retrieved sources via ${aiConfig.activeProvider}...`,
  });

  const structuredRun = await runWithAIProvider(
    {
      primaryProvider: aiConfig.activeProvider,
      fallbackProvider: aiConfig.fallbackProvider,
      models: aiConfig.models,
    },
    (adapter, model) =>
      adapter.structureSearchResults(
        {
          criteria,
          rawResults: rawResultsForAI,
        },
        model
      )
  );
  warnings.push(...structuredRun.warnings);

  emit({
    type: "stage",
    stage: "Normalizing & deduplicating results",
    detail: "Removing duplicate domains and verifying source citations...",
  });

  // Normalize & deduplicate companies by domain or normalized name
  const companiesByKey = new Map<string, CompanyResult>();
  const allowedSourceUrls = new Set(rawResultsForAI.map((r) => r.url));
  const allowedEmails = new Set(
    rawResultsForAI.flatMap((r) => r.extractedEmails.map((e) => e.toLowerCase()))
  );

  for (const c of structuredRun.result.companies) {
    const domain = safeDomain(c.website) || safeDomain(c.sourceUrl);
    const key = domain || c.name.toLowerCase().trim();
    if (!key) continue;

    const verifiedSource = allowedSourceUrls.has(c.sourceUrl)
      ? c.sourceUrl
      : rawResultsForAI[0]?.url ?? c.sourceUrl;

    const matchingPage = rawResultsForAI.find(
      (r) => safeDomain(r.url) === domain || r.url === verifiedSource
    );
    const pageEmail = matchingPage?.extractedEmails[0] ?? null;

    const verificationStatus: VerificationStatus =
      c.website && c.careersPage
        ? "verified"
        : c.website || matchingPage
          ? "partially_verified"
          : "unverified";

    if (!companiesByKey.has(key)) {
      companiesByKey.set(key, {
        id: generateId("comp"),
        name: c.name,
        domain: domain || key,
        website: c.website || (domain ? `https://${domain}` : null),
        industry: c.industry || criteria.companyCategory || "Other",
        companyType: c.companyType,
        employeeCount: c.employeeCount,
        employeeCountSource: c.employeeCount ? verifiedSource : null,
        headquarters: c.headquarters,
        localOffice: c.localOffice,
        location:
          c.localOffice ||
          c.headquarters ||
          [criteria.city, criteria.state, criteria.country].filter(Boolean).join(", ") ||
          "Not specified",
        linkedinUrl: c.linkedinUrl,
        careersPage: c.careersPage,
        hiringStatus: "unknown",
        verificationStatus,
        sourceDescription: matchingPage?.content.slice(0, 400) || null,
        aiSummary: c.description || null,
        publicHrEmail: pageEmail,
        hrContactSource: pageEmail ? matchingPage?.url ?? verifiedSource : null,
        sources: [
          {
            url: verifiedSource,
            title: matchingPage?.title || c.name,
            fetchedAt: nowIso,
            snippet: matchingPage?.content.slice(0, 240),
          },
        ],
        discoveredAt: nowIso,
      });
    }
  }

  // Ensure every vacancy maps to a company record and deduplicate vacancies by jobUrl
  const seenJobUrls = new Set<string>();
  const vacancies: JobVacancyResult[] = [];

  for (const v of structuredRun.result.vacancies) {
    if (!v.jobUrl || seenJobUrls.has(v.jobUrl)) continue;
    seenJobUrls.add(v.jobUrl);

    const jobDomain = safeDomain(v.jobUrl);
    let comp = Array.from(companiesByKey.values()).find(
      (c) =>
        c.name.toLowerCase() === v.companyName.toLowerCase() ||
        (jobDomain && c.domain === jobDomain)
    );

    if (!comp) {
      comp = {
        id: generateId("comp"),
        name: v.companyName,
        domain: jobDomain || v.companyName.toLowerCase().replace(/\s+/g, "-"),
        website: null,
        industry: criteria.companyCategory || "Other",
        companyType: null,
        employeeCount: null,
        employeeCountSource: null,
        headquarters: null,
        localOffice: v.location,
        location: v.location,
        linkedinUrl: null,
        careersPage: null,
        hiringStatus: v.vacancyStatus === "closed" ? "no_openings" : "active",
        verificationStatus: "partially_verified",
        sourceDescription: null,
        aiSummary: null,
        publicHrEmail: null,
        hrContactSource: null,
        sources: [{ url: v.jobUrl, title: v.jobTitle, fetchedAt: nowIso }],
        discoveredAt: nowIso,
      };
      companiesByKey.set(comp.domain, comp);
    } else if (v.vacancyStatus !== "closed") {
      comp.hiringStatus = "active";
    }

    const verificationStatus: VerificationStatus =
      v.vacancyStatus === "verified_active"
        ? "verified"
        : v.vacancyStatus === "appears_active"
          ? "partially_verified"
          : "unverified";

    vacancies.push({
      id: generateId("job"),
      companyId: comp.id,
      companyName: comp.name,
      jobTitle: v.jobTitle,
      description: v.description || "See source job URL for full posting details.",
      requiredSkills: v.requiredSkills,
      experience: v.experience,
      jobLevel: v.jobLevel,
      employmentType: criteria.employmentType || null,
      workMode: v.workMode,
      location: v.location,
      postingDate: v.postingDate,
      salary: v.salary,
      jobUrl: v.jobUrl,
      applicationUrl: v.applicationUrl || v.jobUrl,
      vacancyStatus: v.vacancyStatus,
      verificationStatus,
      sources: [{ url: v.jobUrl, title: v.jobTitle, fetchedAt: nowIso }],
      discoveredAt: nowIso,
    });
  }

  // Strictly enforce no fabricated emails: only keep emails that actually appeared in fetched/raw text
  const rawJoinedText = rawResultsForAI.map((r) => r.content.toLowerCase()).join(" ");
  const seenContactKeys = new Set<string>();
  const contacts: RecruiterContactResult[] = [];

  for (const rc of structuredRun.result.recruiterContacts) {
    let validEmail = rc.publicEmail?.trim().toLowerCase() || null;
    if (validEmail && !allowedEmails.has(validEmail) && !rawJoinedText.includes(validEmail)) {
      validEmail = null;
    }
    if (!validEmail && !rc.linkedinUrl && !rc.sourceUrl) continue;

    const key = `${rc.companyName.toLowerCase()}|${validEmail || ""}|${rc.linkedinUrl || rc.sourceUrl}`;
    if (seenContactKeys.has(key)) continue;
    seenContactKeys.add(key);

    const comp = Array.from(companiesByKey.values()).find(
      (c) => c.name.toLowerCase() === rc.companyName.toLowerCase()
    );
    if (comp && validEmail && !comp.publicHrEmail) {
      comp.publicHrEmail = validEmail;
      comp.hrContactSource = rc.sourceUrl;
    }

    contacts.push({
      id: generateId("cnt"),
      companyId: comp?.id ?? generateId("comp"),
      companyName: rc.companyName,
      recruiterName: rc.recruiterName,
      designation: rc.designation,
      publicEmail: validEmail,
      linkedinUrl: rc.linkedinUrl,
      contactType: rc.contactType,
      sourceUrl: rc.sourceUrl,
      verificationStatus: validEmail ? "verified" : "partially_verified",
      discoveredAt: nowIso,
    });
  }

  const companies = Array.from(companiesByKey.values()).slice(0, criteria.maxResults);
  emit({
    type: "result",
    payload: {
      status: warnings.length > 0 && companies.length === 0 ? "partial" : "completed",
      providerUsed: structuredRun.providerUsed,
      searchProviderUsed,
      companies,
      vacancies,
      contacts,
      warnings,
    },
  });
}
