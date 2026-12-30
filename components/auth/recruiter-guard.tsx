"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, ShieldAlert } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useDemoStore } from "@/lib/store/demo-store";

/**
 * Blocks signed-in live candidates from rendering or interacting with
 * recruiter-only routes (/, /dashboard, /candidates, /jobs/[id], /admin)
 * and redirects them straight to /portal/.
 */
export function RecruiterGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { isLiveSupabase, liveStatus, liveIsRecruiter } = useDemoStore();
  const isCandidateBlocked =
    isLiveSupabase && liveStatus === "connected" && !liveIsRecruiter;

  useEffect(() => {
    if (isCandidateBlocked) {
      router.replace("/portal/");
    }
  }, [isCandidateBlocked, router]);

  if (isLiveSupabase && liveStatus === "loading") {
    return (
      <Card className="mx-auto max-w-lg">
        <CardContent className="flex items-center justify-center gap-2 p-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-brand-navy" />
          Checking workspace access...
        </CardContent>
      </Card>
    );
  }

  if (isCandidateBlocked) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardContent className="space-y-3 p-10 text-center">
          <ShieldAlert className="mx-auto h-9 w-9 text-amber-600" />
          <h1 className="text-xl font-bold text-slate-900">
            Recruiter access restricted
          </h1>
          <p className="text-sm text-muted-foreground">
            Your account is registered as a candidate. Redirecting you to your
            Candidate Portal...
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <Link
              href="/portal/"
              className="inline-flex h-9 items-center rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Open Candidate Portal →
            </Link>
            <Link
              href="/jobs/"
              className="inline-flex h-9 items-center rounded-lg border border-border bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Browse Jobs
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  return <>{children}</>;
}
