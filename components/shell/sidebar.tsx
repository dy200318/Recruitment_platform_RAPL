"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Briefcase,
  LayoutDashboard,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  UserCheck,
  UserRound,
  X,
} from "lucide-react";
import { useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils";

interface SidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
  drawerOnly?: boolean;
}

export function Sidebar({
  mobileOpen,
  onClose,
  drawerOnly = false,
}: SidebarProps) {
  const pathname = usePathname();
  const {
    db,
    role,
    isLiveSupabase,
    liveStatus,
    liveIsRecruiter,
    activeShortlistToken,
    refreshLiveData,
    signOutLive,
    resetDemoData,
  } = useDemoStore();
  const effectiveRole =
    isLiveSupabase && liveStatus === "connected" && !liveIsRecruiter
      ? "candidate"
      : role;

  const firstJobId = db.jobs[0]?.id;
  const firstCandidateId = db.candidates[0]?.id;
  const preferredShortlistToken = isLiveSupabase
    ? (db.shortlists.find((s) => s.token === activeShortlistToken)?.token ??
      db.shortlists[0]?.token)
    : "demo-shortlist-01";

  const allNavItems = [
    {
      label: "Dashboard",
      href: "/dashboard",
      icon: LayoutDashboard,
      match: pathname === "/" || pathname.startsWith("/dashboard"),
      roles: ["recruiter"],
      show: true,
    },
    {
      label: isLiveSupabase ? "Pipeline Board" : "Nursing Pipeline",
      href: isLiveSupabase
        ? (firstJobId ? `/jobs/${firstJobId}` : "/dashboard")
        : "/jobs/job-nursing-de",
      icon: Briefcase,
      match:
        pathname.startsWith("/jobs/") &&
        pathname !== "/jobs/",
      roles: ["recruiter"],
      show: !isLiveSupabase || Boolean(firstJobId),
    },
    {
      label: "Browse Jobs",
      href: "/jobs",
      icon: Search,
      match: pathname === "/jobs" || pathname === "/jobs/",
      roles: ["recruiter", "candidate"],
      show: true,
    },
    {
      label: "Applied Jobs",
      href: "/jobs/?tab=applied",
      icon: Briefcase,
      match: false,
      roles: ["candidate"],
      show: true,
    },
    {
      label: "Candidates",
      href: "/candidates",
      icon: UserCheck,
      match: pathname === "/candidates" || pathname === "/candidates/",
      roles: ["recruiter"],
      show: true,
    },
    {
      label: isLiveSupabase ? "Candidate Profile" : "Sample Candidate",
      href: isLiveSupabase
        ? (firstCandidateId ? `/candidates/${firstCandidateId}` : "/dashboard")
        : "/candidates/cand-01",
      icon: UserCheck,
      match:
        pathname.startsWith("/candidates/") &&
        pathname !== "/candidates/",
      roles: ["recruiter"],
      show: !isLiveSupabase || Boolean(firstCandidateId),
    },
    {
      label: "Client Shortlist",
      href: preferredShortlistToken
        ? `/s/${preferredShortlistToken}`
        : "/dashboard",
      icon: Share2,
      match: pathname.startsWith("/s/"),
      roles: ["recruiter", "client"],
      show: !isLiveSupabase || Boolean(preferredShortlistToken),
    },
    {
      label: "Candidate Portal",
      href: "/portal",
      icon: UserRound,
      match: pathname.startsWith("/portal"),
      roles: ["recruiter", "candidate"],
      show: true,
    },
    {
      label: "Reports & Analytics",
      href: "/reports",
      icon: BarChart3,
      match: pathname.startsWith("/reports"),
      roles: ["recruiter"],
      show: true,
    },
    {
      label: "Admin & Privacy",
      href: "/admin",
      icon: ShieldCheck,
      match: pathname.startsWith("/admin"),
      roles: ["recruiter"],
      show: true,
    },
  ];

  const navItems = allNavItems.filter(
    (item) => item.show && item.roles.includes(effectiveRole),
  );

  const content = (
    <div className="flex h-full flex-col bg-brand-navy text-slate-100">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <Link
          href={effectiveRole === "candidate" ? "/portal" : "/dashboard"}
          onClick={onClose}
          className="flex items-center gap-2.5"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-teal text-sm font-bold text-white shadow-sm">
            RA
          </div>
          <div className="leading-tight">
            <p className="text-sm font-semibold tracking-tight text-white">
              Right Advisors
            </p>
            <p className="text-[11px] text-slate-300">Recruitment Platform</p>
          </div>
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {isLiveSupabase ? "Navigation" : "Demo Screens"}
        </p>
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  item.match
                    ? "bg-white/15 text-white shadow-sm"
                    : "text-slate-300 hover:bg-white/10 hover:text-white",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {effectiveRole === "recruiter" ? (
          <div className="mt-6">
            <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Mandates ({db.jobs.length})
            </p>
            <div className="space-y-0.5">
              {db.jobs.map((job) => {
                const active =
                  pathname === `/jobs/${job.id}` ||
                  pathname === `/jobs/${job.id}/`;
                const appCount = db.applications.filter(
                  (a) => a.jobId === job.id,
                ).length;
                return (
                  <Link
                    key={job.id}
                    href={`/jobs/${job.id}`}
                    onClick={onClose}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-md px-3 py-1.5 text-xs transition-colors",
                      active
                        ? "bg-brand-teal/90 font-medium text-white"
                        : "text-slate-300 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    <span className="truncate">{job.title}</span>
                    <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium">
                      {appCount}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mt-6 rounded-lg border border-white/10 bg-white/5 p-3 text-[11px] leading-relaxed text-slate-300">
            <p className="font-semibold text-white">
              {role === "client" ? "Client view" : "Candidate view"}
            </p>
            <p className="mt-1 text-slate-400">
              Internal mandates, pipelines, and recruiter notes are hidden for
              this role.
              {isLiveSupabase && role === "candidate" && liveStatus === "connected"
                ? ""
                : (
                  <>
                    {" "}
                    Use <strong className="text-slate-200">Viewing as</strong>{" "}
                    in the top bar to switch back to Recruiter.
                  </>
                )}
            </p>
          </div>
        )}
      </div>

      <div className="border-t border-white/10 p-3">
        {isLiveSupabase ? (
          liveStatus === "connected" ? (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  void refreshLiveData({ silent: true });
                  onClose();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh live data
              </button>
              <button
                type="button"
                onClick={() => {
                  signOutLive();
                  onClose();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              onClick={onClose}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-teal px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-teal/90"
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign in (Supabase)
            </Link>
          )
        ) : (
          <button
            type="button"
            onClick={() => {
              resetDemoData();
              onClose();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset sample data
          </button>
        )}
        <p className="mt-2 text-center text-[10px] text-slate-400">
          {isLiveSupabase ? "Stage B • Supabase Live" : "Stage A • Clickable Demo"}
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar rail (disabled when lean top-nav shell uses drawerOnly) */}
      {!drawerOnly ? (
        <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
          {content}
        </aside>
      ) : null}

      {/* Slide-over navigation drawer */}
      {mobileOpen ? (
        <div className={cn("fixed inset-0 z-40", !drawerOnly && "lg:hidden")}>
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] shadow-2xl">
            {content}
          </aside>
        </div>
      ) : null}
    </>
  );
}
