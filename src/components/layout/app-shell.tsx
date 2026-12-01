"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  LayoutDashboard,
  Search,
  Table2,
  Users,
  FileText,
  Mail,
  Briefcase,
  Settings,
  Radar,
  Sun,
  Moon,
  Menu,
  X,
  Cpu,
  Globe,
  HardDrive,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useCareerSnapshot } from "@/lib/client/storage";
import type { ProviderStatusInfo } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/search", label: "New Search", icon: Search },
  { href: "/results", label: "Search Results", icon: Table2 },
  { href: "/contacts", label: "Recruiter Contacts", icon: Users },
  { href: "/resumes", label: "Resume Manager", icon: FileText },
  { href: "/emails", label: "Email Templates", icon: Mail },
  { href: "/applications", label: "Application Tracker", icon: Briefcase },
  { href: "/settings", label: "Settings", icon: Settings },
];

interface SidebarContentProps {
  pathname: string;
  vacanciesCount: number;
  contactsCount: number;
  applicationsCount: number;
  storageKb: number;
  onNavigate?: () => void;
}

function SidebarContent({
  pathname,
  vacanciesCount,
  contactsCount,
  applicationsCount,
  storageKb,
  onNavigate,
}: SidebarContentProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
          <Radar className="h-5 w-5" />
        </div>
        <div>
          <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-50">
            CareerRadar AI
          </div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Free Local Edition
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

          let countBadge: number | null = null;
          if (item.href === "/results" && vacanciesCount > 0) {
            countBadge = vacanciesCount;
          } else if (item.href === "/contacts" && contactsCount > 0) {
            countBadge = contactsCount;
          } else if (item.href === "/applications" && applicationsCount > 0) {
            countBadge = applicationsCount;
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
              )}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </span>
              {countBadge !== null && (
                <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {countBadge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-4 text-xs dark:border-slate-800">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-1.5 font-medium">
              <HardDrive className="h-3.5 w-3.5" />
              Local Store
            </span>
            <span className="font-mono text-[11px]">{storageKb} KB</span>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            Database-free mode. Results & resumes stay in your browser; API keys stay server-side.
          </p>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [globalQuery, setGlobalQuery] = React.useState("");
  const [providerStatuses, setProviderStatuses] = React.useState<ProviderStatusInfo[]>([]);
  const snapshot = useCareerSnapshot();

  React.useEffect(() => {
    let active = true;
    fetch("/api/providers/status")
      .then((r) => r.json())
      .then((d) => {
        if (active && Array.isArray(d.providers)) {
          setProviderStatuses(d.providers);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const activeProviderConfigured = React.useMemo(() => {
    if (snapshot.aiSettings.activeProvider === "manual") return true;
    const found = providerStatuses.find((p) => p.id === snapshot.aiSettings.activeProvider);
    return found?.configured ?? false;
  }, [providerStatuses, snapshot.aiSettings.activeProvider]);

  const tavilyConfigured = React.useMemo(
    () => providerStatuses.find((p) => p.id === "tavily")?.configured ?? false,
    [providerStatuses]
  );

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = globalQuery.trim();
    router.push(q ? `/results?q=${encodeURIComponent(q)}` : "/results");
  };

  const storageKb = Math.round(snapshot.storageBytes / 1024);

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100">
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent
            pathname={pathname}
            vacanciesCount={snapshot.vacancies.length}
            contactsCount={snapshot.contacts.length}
            applicationsCount={snapshot.applications.length}
            storageKb={storageKb}
          />
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
            <div className="absolute right-2 top-3">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <SidebarContent
              pathname={pathname}
              vacanciesCount={snapshot.vacancies.length}
              contactsCount={snapshot.contacts.length}
              applicationsCount={snapshot.applications.length}
              storageKb={storageKb}
              onNavigate={() => setMobileOpen(false)}
            />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90 lg:px-6">
          <div className="flex flex-1 items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <form onSubmit={handleGlobalSearch} className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Filter discovered companies, roles, or skills..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </form>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/settings" className="hidden sm:inline-flex">
              <Badge
                variant={activeProviderConfigured ? "success" : "warning"}
                className="cursor-pointer"
                title="Click to configure AI provider in Settings"
              >
                <Cpu className="h-3 w-3" />
                <span className="capitalize">{snapshot.aiSettings.activeProvider}</span>
                <span>{activeProviderConfigured ? "Ready" : "Key Needed"}</span>
              </Badge>
            </Link>

            <Link href="/settings" className="hidden md:inline-flex">
              <Badge
                variant={tavilyConfigured ? "default" : "secondary"}
                className="cursor-pointer"
                title="Web search provider status"
              >
                <Globe className="h-3 w-3" />
                {tavilyConfigured ? "Tavily Live" : "Manual URL Mode"}
              </Badge>
            </Link>

            {snapshot.hydrated && (
              <Button
                variant="outline"
                size="icon"
                onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
                aria-label="Toggle color theme"
                title="Switch Light / Dark theme"
              >
                {resolvedTheme === "dark" ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-slate-700" />
                )}
              </Button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">{children}</main>

        <footer className="border-t border-slate-200 px-6 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Verification Notice: Public recruiter details and vacancy statuses retrieved from external web pages must be independently verified on official company portals prior to outreach.
        </footer>
      </div>
    </div>
  );
}
