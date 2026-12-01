"use client";

import { useSyncExternalStore, useCallback } from "react";
import type {
  AIProviderId,
  AISettingsConfig,
  AITaskKey,
  CompanyResult,
  EmailTemplateItem,
  JobApplicationItem,
  JobVacancyResult,
  RecruiterContactResult,
  ResumeVersion,
  SearchRunRecord,
} from "@/types/domain";

const STORAGE_KEYS = {
  aiSettings: "cr_ai_settings_v1",
  searchRuns: "cr_search_runs_v1",
  companies: "cr_companies_v1",
  vacancies: "cr_vacancies_v1",
  contacts: "cr_contacts_v1",
  resumes: "cr_resumes_v1",
  emailTemplates: "cr_email_templates_v1",
  applications: "cr_applications_v1",
} as const;

const STORE_EVENT = "careerradar:storage-updated";

export const DEFAULT_AI_SETTINGS: AISettingsConfig = {
  activeProvider: "gemini",
  strictSingleProvider: true,
  fallbackProvider: "none",
  taskProviders: {
    searchStructuring: "default",
    companyAnalysis: "default",
    jobAnalysis: "default",
    resumeMatching: "default",
    emailGeneration: "default",
  },
  models: {
    anthropic: "claude-3-5-sonnet-latest",
    openai: "gpt-4o-mini",
    gemini: "gemini-2.5-flash",
  },
  allowResumeTransmission: false,
  preferredSearchMode: "auto",
};

export function resolveAIConfigForTask(
  settings: AISettingsConfig,
  task: AITaskKey
): {
  activeProvider: AIProviderId;
  fallbackProvider: AIProviderId | "none";
  models: AISettingsConfig["models"];
} {
  const override = settings.taskProviders?.[task];
  const chosenProvider: AIProviderId =
    override && override !== "default" ? override : settings.activeProvider;

  return {
    activeProvider: chosenProvider,
    fallbackProvider: settings.strictSingleProvider ? "none" : settings.fallbackProvider,
    models: settings.models,
  };
}

function safeRead<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): { ok: boolean; error?: string } {
  if (typeof window === "undefined") return { ok: false };
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent(STORE_EVENT, { detail: { key } }));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Browser localStorage quota exceeded. Remove old files or large resume previews.",
    };
  }
}

export function getStorageUsageBytes(): number {
  if (typeof window === "undefined") return 0;
  let total = 0;
  for (const key of Object.values(STORAGE_KEYS)) {
    const item = window.localStorage.getItem(key);
    if (item) total += item.length * 2;
  }
  return total;
}

export const careerStore = {
  getAISettings: (): AISettingsConfig => {
    const raw = safeRead<Partial<AISettingsConfig>>(
      STORAGE_KEYS.aiSettings,
      DEFAULT_AI_SETTINGS
    );
    return {
      ...DEFAULT_AI_SETTINGS,
      ...raw,
      models: {
        ...DEFAULT_AI_SETTINGS.models,
        ...(raw.models ?? {}),
      },
      taskProviders: {
        ...DEFAULT_AI_SETTINGS.taskProviders,
        ...(raw.taskProviders ?? {}),
      },
    };
  },
  saveAISettings: (cfg: AISettingsConfig) => safeWrite(STORAGE_KEYS.aiSettings, cfg),

  getSearchRuns: () => safeRead<SearchRunRecord[]>(STORAGE_KEYS.searchRuns, []),
  addSearchRun: (run: SearchRunRecord) => {
    const existing = safeRead<SearchRunRecord[]>(STORAGE_KEYS.searchRuns, []);
    return safeWrite(STORAGE_KEYS.searchRuns, [run, ...existing].slice(0, 40));
  },
  deleteSearchRun: (runId: string) => {
    const existing = safeRead<SearchRunRecord[]>(STORAGE_KEYS.searchRuns, []);
    return safeWrite(
      STORAGE_KEYS.searchRuns,
      existing.filter((r) => r.id !== runId)
    );
  },

  getCompanies: () => safeRead<CompanyResult[]>(STORAGE_KEYS.companies, []),
  saveCompanies: (items: CompanyResult[]) => safeWrite(STORAGE_KEYS.companies, items),
  mergeCompanies: (incoming: CompanyResult[]) => {
    const existing = safeRead<CompanyResult[]>(STORAGE_KEYS.companies, []);
    const byKey = new Map<string, CompanyResult>();
    for (const c of existing) {
      byKey.set((c.domain || c.name).toLowerCase(), c);
    }
    for (const c of incoming) {
      const k = (c.domain || c.name).toLowerCase();
      const prev = byKey.get(k);
      byKey.set(k, prev ? { ...prev, ...c, id: prev.id, saved: prev.saved } : c);
    }
    return safeWrite(STORAGE_KEYS.companies, Array.from(byKey.values()));
  },
  toggleSaveCompany: (id: string) => {
    const existing = safeRead<CompanyResult[]>(STORAGE_KEYS.companies, []);
    return safeWrite(
      STORAGE_KEYS.companies,
      existing.map((c) => (c.id === id ? { ...c, saved: !c.saved } : c))
    );
  },

  getVacancies: () => safeRead<JobVacancyResult[]>(STORAGE_KEYS.vacancies, []),
  saveVacancies: (items: JobVacancyResult[]) => safeWrite(STORAGE_KEYS.vacancies, items),
  mergeVacancies: (incoming: JobVacancyResult[]) => {
    const existing = safeRead<JobVacancyResult[]>(STORAGE_KEYS.vacancies, []);
    const byUrl = new Map<string, JobVacancyResult>();
    for (const v of existing) {
      byUrl.set(v.jobUrl.toLowerCase(), v);
    }
    for (const v of incoming) {
      const k = v.jobUrl.toLowerCase();
      const prev = byUrl.get(k);
      byUrl.set(k, prev ? { ...prev, ...v, id: prev.id, saved: prev.saved } : v);
    }
    return safeWrite(STORAGE_KEYS.vacancies, Array.from(byUrl.values()));
  },
  updateVacancy: (id: string, patch: Partial<JobVacancyResult>) => {
    const existing = safeRead<JobVacancyResult[]>(STORAGE_KEYS.vacancies, []);
    return safeWrite(
      STORAGE_KEYS.vacancies,
      existing.map((v) => (v.id === id ? { ...v, ...patch } : v))
    );
  },

  getContacts: () => safeRead<RecruiterContactResult[]>(STORAGE_KEYS.contacts, []),
  mergeContacts: (incoming: RecruiterContactResult[]) => {
    const existing = safeRead<RecruiterContactResult[]>(STORAGE_KEYS.contacts, []);
    const byKey = new Map<string, RecruiterContactResult>();
    for (const c of existing) {
      byKey.set(`${c.companyName}|${c.publicEmail ?? ""}|${c.sourceUrl}`.toLowerCase(), c);
    }
    for (const c of incoming) {
      const k = `${c.companyName}|${c.publicEmail ?? ""}|${c.sourceUrl}`.toLowerCase();
      const prev = byKey.get(k);
      byKey.set(k, prev ? { ...prev, ...c, id: prev.id } : c);
    }
    return safeWrite(STORAGE_KEYS.contacts, Array.from(byKey.values()));
  },
  deleteContact: (id: string) => {
    const existing = safeRead<RecruiterContactResult[]>(STORAGE_KEYS.contacts, []);
    return safeWrite(
      STORAGE_KEYS.contacts,
      existing.filter((c) => c.id !== id)
    );
  },

  getResumes: () => safeRead<ResumeVersion[]>(STORAGE_KEYS.resumes, []),
  saveResumes: (items: ResumeVersion[]) => safeWrite(STORAGE_KEYS.resumes, items),

  getEmailTemplates: () => safeRead<EmailTemplateItem[]>(STORAGE_KEYS.emailTemplates, []),
  saveEmailTemplates: (items: EmailTemplateItem[]) =>
    safeWrite(STORAGE_KEYS.emailTemplates, items),

  getApplications: () => safeRead<JobApplicationItem[]>(STORAGE_KEYS.applications, []),
  saveApplications: (items: JobApplicationItem[]) => safeWrite(STORAGE_KEYS.applications, items),

  clearAllResearchData: () => {
    if (typeof window === "undefined") return;
    for (const key of Object.values(STORAGE_KEYS)) {
      if (key !== STORAGE_KEYS.aiSettings) {
        window.localStorage.removeItem(key);
      }
    }
    window.dispatchEvent(new CustomEvent(STORE_EVENT, { detail: { key: "all" } }));
  },

  exportBackupJson: () => {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        aiSettings: careerStore.getAISettings(),
        searchRuns: careerStore.getSearchRuns(),
        companies: careerStore.getCompanies(),
        vacancies: careerStore.getVacancies(),
        contacts: careerStore.getContacts(),
        resumes: careerStore.getResumes().map((r) => ({ ...r, previewDataUrl: null })),
        emailTemplates: careerStore.getEmailTemplates(),
        applications: careerStore.getApplications(),
      },
      null,
      2
    );
  },
};

export interface CareerSnapshot {
  aiSettings: AISettingsConfig;
  searchRuns: SearchRunRecord[];
  companies: CompanyResult[];
  vacancies: JobVacancyResult[];
  contacts: RecruiterContactResult[];
  resumes: ResumeVersion[];
  emailTemplates: EmailTemplateItem[];
  applications: JobApplicationItem[];
  storageBytes: number;
  hydrated: boolean;
}

const EMPTY_SNAPSHOT: CareerSnapshot = {
  aiSettings: DEFAULT_AI_SETTINGS,
  searchRuns: [],
  companies: [],
  vacancies: [],
  contacts: [],
  resumes: [],
  emailTemplates: [],
  applications: [],
  storageBytes: 0,
  hydrated: false,
};

let cachedSnapshot: CareerSnapshot = EMPTY_SNAPSHOT;
let cachedSignature = "";

function readSnapshot(): CareerSnapshot {
  if (typeof window === "undefined") return EMPTY_SNAPSHOT;
  const sig = Object.values(STORAGE_KEYS)
    .map((k) => window.localStorage.getItem(k) ?? "")
    .join("|");
  if (sig === cachedSignature && cachedSnapshot.hydrated) {
    return cachedSnapshot;
  }
  cachedSignature = sig;
  cachedSnapshot = {
    aiSettings: careerStore.getAISettings(),
    searchRuns: careerStore.getSearchRuns(),
    companies: careerStore.getCompanies(),
    vacancies: careerStore.getVacancies(),
    contacts: careerStore.getContacts(),
    resumes: careerStore.getResumes(),
    emailTemplates: careerStore.getEmailTemplates(),
    applications: careerStore.getApplications(),
    storageBytes: getStorageUsageBytes(),
    hydrated: true,
  };
  return cachedSnapshot;
}

function subscribeSnapshot(callback: () => void) {
  const handler = () => {
    cachedSignature = "";
    callback();
  };
  window.addEventListener(STORE_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(STORE_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

export function useCareerSnapshot() {
  const snapshot = useSyncExternalStore(
    subscribeSnapshot,
    readSnapshot,
    () => EMPTY_SNAPSHOT
  );

  const refresh = useCallback(() => {
    cachedSignature = "";
    window.dispatchEvent(new CustomEvent(STORE_EVENT, { detail: { key: "refresh" } }));
  }, []);

  return { ...snapshot, refresh };
}
