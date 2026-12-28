"use client";

import { FlaskConical, Menu } from "lucide-react";
import { useDemoStore } from "@/lib/store/demo-store";
import { NotificationsMenu } from "./notifications-menu";
import { RoleSwitcher } from "./role-switcher";

interface TopBarProps {
  onOpenMenu: () => void;
}

export function TopBar({ onOpenMenu }: TopBarProps) {
  const { role } = useDemoStore();

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-white/95 backdrop-blur">
      {/* Persistent Stage A demo disclaimer banner on every screen */}
      <div className="flex items-center justify-center gap-2 border-b border-amber-200/80 bg-amber-50 px-4 py-1 text-center text-xs font-medium text-amber-900">
        <FlaskConical className="h-3.5 w-3.5 shrink-0 text-amber-700" />
        <span>
          <strong>Prototype — sample data.</strong> Fictional candidates &amp;
          clients; changes stay in browser memory and reset on refresh.
        </span>
      </div>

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
              Right Advisors • Solo Prototype (Stage A)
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
