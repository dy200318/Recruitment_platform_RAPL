"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Database, FlaskConical, LogIn, Menu, Search } from "lucide-react";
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
  const { db, role, isLiveSupabase, liveStatus, liveUserEmail, pushToast } =
    useDemoStore();
  const [quickQuery, setQuickQuery] = useState("");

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
      label: "Candidates",
      href: "/candidates",
      active: pathname.startsWith("/candidates"),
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
  ].filter((item) => item.roles.includes(role));

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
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
    <header className="sticky top-0 z-20 border-b border-border bg-white/95 backdrop-blur">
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
              href="/login"
              className="rounded bg-brand-navy px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-brand-royal"
            >
              Sign in →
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
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3 lg:gap-5">
          <button
            type="button"
            onClick={onOpenMenu}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-white text-brand-navy hover:bg-blue-50"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link
            href={role === "candidate" ? "/portal" : "/dashboard"}
            className="flex shrink-0 items-center gap-2"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-navy text-xs font-extrabold text-white shadow-sm">
              RA
            </span>
            <span className="hidden text-sm font-extrabold tracking-tight text-brand-navy sm:inline">
              Right Advisors
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-md px-2.5 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors",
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

        <div className="flex items-center gap-2">
          {role === "recruiter" ? (
            <form
              onSubmit={handleQuickSearch}
              className="relative hidden xl:block"
            >
              <input
                type="search"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Search candidate"
                aria-label="Quick search candidates"
                className="h-8 w-48 rounded-md border border-border bg-slate-50 pl-3 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-navy focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Run candidate search"
                className="absolute right-2 top-1.5 text-slate-400 hover:text-brand-navy"
              >
                <Search className="h-4 w-4" />
              </button>
            </form>
          ) : null}

          {role === "recruiter" ? <NotificationsMenu /> : null}
          <RoleSwitcher />
        </div>
      </div>
    </header>
  );
}
