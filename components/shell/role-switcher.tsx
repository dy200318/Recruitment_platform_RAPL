"use client";

import { useRouter } from "next/navigation";
import { Briefcase, Building2, UserRound } from "lucide-react";
import { useDemoStore } from "@/lib/store/demo-store";
import type { DemoRole } from "@/lib/types";
import { cn } from "@/lib/utils";

const ROLE_OPTIONS: {
  id: DemoRole;
  label: string;
  icon: typeof Briefcase;
  href: string;
}[] = [
  { id: "recruiter", label: "Recruiter", icon: Briefcase, href: "/dashboard" },
  {
    id: "client",
    label: "Client",
    icon: Building2,
    href: "/s/demo-shortlist-01",
  },
  { id: "candidate", label: "Candidate", icon: UserRound, href: "/portal" },
];

export function RoleSwitcher() {
  const {
    db,
    isLiveSupabase,
    liveStatus,
    liveIsRecruiter,
    activeShortlistToken,
    role,
    setRole,
    pushToast,
  } = useDemoStore();
  const router = useRouter();

  // Hide the demo preview switcher from real signed-in candidate accounts
  if (isLiveSupabase && liveStatus === "connected" && !liveIsRecruiter) {
    return null;
  }

  const liveClientHref =
    db.shortlists.find((s) => s.token === activeShortlistToken)?.token ??
    db.shortlists[0]?.token;

  const handleSwitch = (opt: (typeof ROLE_OPTIONS)[number]) => {
    if (opt.id === "client" && isLiveSupabase) {
      if (!liveClientHref) {
        pushToast({
          title: "No shortlist created yet",
          description:
            "Open a job board and click Submit for client review to generate a live shortlist link.",
          variant: "warning",
        });
        return;
      }
      setRole("client");
      router.push(`/s/${liveClientHref}`);
      return;
    }
    setRole(opt.id);
    router.push(opt.href);
  };

  return (
    <div className="flex shrink-0 items-center gap-1 rounded-lg border border-border bg-slate-100/90 p-0.5 sm:gap-1.5">
      <span className="hidden pl-2 pr-1 text-[11px] font-medium uppercase tracking-wide text-slate-500 xl:inline">
        Viewing as
      </span>
      {ROLE_OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = role === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => handleSwitch(opt)}
            title={opt.label}
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-all sm:gap-1.5 sm:px-2.5 sm:text-xs",
              active
                ? "bg-white text-brand-navy shadow-sm ring-1 ring-slate-200"
                : "text-slate-600 hover:bg-white/60 hover:text-slate-900",
            )}
            aria-pressed={active}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="sr-only sm:not-sr-only">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
