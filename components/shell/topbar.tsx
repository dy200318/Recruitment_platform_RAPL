"use client";

import Link from "next/link";
import { Database, FlaskConical, LogIn, Menu } from "lucide-react";
import { useDemoStore } from "@/lib/store/demo-store";
import { NotificationsMenu } from "./notifications-menu";
import { RoleSwitcher } from "./role-switcher";

interface TopBarProps {
  onOpenMenu: () => void;
}

export function TopBar({ onOpenMenu }: TopBarProps) {
  const { role, isLiveSupabase, liveStatus, liveUserEmail } = useDemoStore();

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-white/95 backdrop-blur">
      {/* Persistent status banner (Stage A sample mode vs Stage B live Supabase) */}
      {isLiveSupabase ? (
        liveStatus === "connected" ? (
          <div className="flex items-center justify-center gap-2 border-b border-teal-200/80 bg-teal-50 px-4 py-1 text-center text-xs font-medium text-teal-900">
            <Database className="h-3.5 w-3.5 shrink-0 text-teal-700" />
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
              className="rounded bg-amber-900 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-amber-800"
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

      <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMenu}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-white text-slate-700 hover:bg-slate-50 lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="hidden sm:block">
            <p className="text-xs font-medium text-slate-500">
              {isLiveSupabase
                ? "Right Advisors • Stage B (Supabase Live)"
                : "Right Advisors • Solo Prototype (Stage A)"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {role === "recruiter" ? <NotificationsMenu /> : null}
          <RoleSwitcher />
        </div>
      </div>
    </header>
  );
}
