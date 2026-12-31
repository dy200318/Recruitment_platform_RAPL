"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Database, FlaskConical, LogIn, Menu } from "lucide-react";
import { PredictiveCandidateSearch } from "@/components/candidate/predictive-search";
import { useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils";
import { NotificationsMenu } from "./notifications-menu";
import { RoleSwitcher } from "./role-switcher";

interface TopBarProps {
  onOpenMenu: () => void;
}

export function TopBar({ onOpenMenu }: TopBarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    db,
    role,
    isLiveSupabase,
    liveStatus,
    liveIsRecruiter,
    liveUserEmail,
    pushToast,
  } = useDemoStore();
  const [quickQuery, setQuickQuery] = useState("");
  const effectiveRole =
    isLiveSupabase && liveStatus === "connected" && !liveIsRecruiter
      ? "candidate"
      : role;

  const navLinks = [
    {
      label: "All Jobs",
      href: "/dashboard",
      active: pathname === "/" || pathname.startsWith("/dashboard"),
      roles: ["recruiter"],
    },
    {
      label: "Browse Jobs",
      href: "/jobs",
      active: pathname === "/jobs" || pathname === "/jobs/",
      roles: ["recruiter", "candidate"],
    },
    {
      label: "Applied Jobs",
      href: "/jobs/?tab=applied",
      active: false,
      roles: ["candidate"],
    },
    {
      label: "Candidates",
      href: "/candidates",
      active: pathname.startsWith("/candidates"),
      roles: ["recruiter"],
    },
    {
      label: "Reports",
      href: "/reports",
      active: pathname.startsWith("/reports"),
      roles: ["recruiter"],
    },
    {
      label: "Admin",
      href: "/admin",
      active: pathname.startsWith("/admin"),
      roles: ["recruiter"],
    },
    {
      label: "Portal",
      href: "/portal",
      active: pathname.startsWith("/portal"),
      roles: ["candidate"],
    },
  ].filter((item) => item.roles.includes(effectiveRole));

  const runQuickSearch = (rawQuery: string) => {
    const q = rawQuery.trim();
    const targetUrl = q ? `/candidates?q=${encodeURIComponent(q)}` : "/candidates";
    router.push(targetUrl);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("ra:candidate-search", { detail: { q } }));
    }

    if (q && (!isLiveSupabase || liveStatus === "connected")) {
      const needle = q.toLowerCase();
      const hasMatch = db.candidates.some((cand) => {
        const app = db.applications.find((a) => a.candidateId === cand.id);
        const job = app ? db.jobs.find((j) => j.id === app.jobId) : undefined;
        return (
          cand.fullName.toLowerCase().includes(needle) ||
          cand.currentRole.toLowerCase().includes(needle) ||
          cand.city.toLowerCase().includes(needle) ||
          cand.skills.some((s) => s.toLowerCase().includes(needle)) ||
          (job?.title.toLowerCase().includes(needle) ?? false)
        );
      });
      if (!hasMatch) {
        pushToast({
          title: "Candidate not found",
          description: `No candidate matched "${q}". Check spelling or clear filters.`,
          variant: "error",
        });
      }
    }
  };

  return (
    <header className="sticky top-0 z-20 border-b border-border/80 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.03)] backdrop-blur-md">
      {/* Persistent status banner */}
      {isLiveSupabase ? (
        liveStatus === "connected" ? (
          <div className="flex items-center justify-center gap-2 border-b border-emerald-200/80 bg-emerald-50 px-4 py-1 text-center text-xs font-medium text-emerald-900">
            <Database className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
            <span>
              <strong>Live database — Supabase.</strong> Changes persist
              {liveUserEmail ? ` • Signed in as ${liveUserEmail}` : ""}.
            </span>
          </div>
        ) : liveStatus === "unauthenticated" ? (
          <div className="flex flex-wrap items-center justify-center gap-2 border-b border-amber-200/80 bg-amber-50 px-4 py-1 text-center text-xs font-medium text-amber-900">
            <LogIn className="h-3.5 w-3.5 shrink-0 text-amber-700" />
            <span>
              <strong>Live mode (Supabase).</strong> Sign in to load and edit
              live jobs, candidates, and shortlists.
            </span>
            <Link
              href="/portal/login"
              className="rounded-md border border-emerald-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50"
            >
              Candidate sign in
            </Link>
            <Link
              href="/login"
              className="rounded-md bg-brand-navy px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-brand-royal"
            >
              Recruiter sign in →
            </Link>
          </div>
        ) : liveStatus === "error" ? (
          <div className="flex items-center justify-center gap-2 border-b border-rose-200 bg-rose-50 px-4 py-1 text-center text-xs font-medium text-rose-900">
            <span>
              <strong>Could not connect to Supabase.</strong> Check your session
              or refresh.
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-1 text-center text-xs font-medium text-slate-700">
            <span>Loading live Supabase workspace...</span>
          </div>
        )
      ) : (
        <div className="flex items-center justify-center gap-2 border-b border-amber-200/80 bg-amber-50 px-4 py-1 text-center text-xs font-medium text-amber-900">
          <FlaskConical className="h-3.5 w-3.5 shrink-0 text-amber-700" />
          <span>
            <strong>Prototype — sample data.</strong> Fictional candidates &amp;
            clients; changes stay in browser memory and reset on refresh.
          </span>
        </div>
      )}

      {/* Lean single-row WorkIndia-style top nav (frees 256px across desktop) */}
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3 lg:gap-5">
          <button
            type="button"
            onClick={onOpenMenu}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-white text-brand-navy hover:bg-blue-50"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link
            href={effectiveRole === "candidate" ? "/portal" : "/dashboard"}
            className="flex shrink-0 items-center gap-2"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-navy text-xs font-extrabold text-white shadow-sm">
              RA
            </span>
            <span className="hidden text-sm font-extrabold tracking-tight text-brand-navy sm:inline">
              Right Advisors
            </span>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors",
                  item.active
                    ? "bg-blue-50 text-brand-navy"
                    : "text-slate-600 hover:bg-slate-100 hover:text-brand-navy",
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {effectiveRole === "recruiter" ? (
            <PredictiveCandidateSearch
              value={quickQuery}
              onChange={setQuickQuery}
              onSubmitQuery={runQuickSearch}
              placeholder="Search candidate"
              ariaLabel="Quick search candidates"
              variant="topbar"
              className="hidden xl:block"
            />
          ) : null}

          {effectiveRole === "recruiter" || effectiveRole === "candidate" ? (
            <NotificationsMenu />
          ) : null}
          <RoleSwitcher />
        </div>
      </div>
    </header>
  );
}
