"use client";

import { useState } from "react";
import { HelpFab } from "./help-fab";
import { Sidebar } from "./sidebar";
import { TopBar } from "./topbar";
import { Toaster } from "@/components/ui/toaster";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <Sidebar
        mobileOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        drawerOnly
      />
      <div className="flex min-h-screen flex-col">
        <TopBar onOpenMenu={() => setDrawerOpen(true)} />
        <main className="flex-1 px-4 pb-20 pt-6 sm:px-6 lg:px-8">{children}</main>
      </div>
      <HelpFab />
      <Toaster />
    </div>
  );
}
