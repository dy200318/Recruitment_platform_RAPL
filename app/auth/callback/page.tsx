"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import {
  getAuthenticatedUser,
  getRecruiterByAuthToken,
  parseSupabaseAuthHash,
  setStoredRoleHint,
  storeLiveSession,
} from "@/lib/data/supabase/auth";
import { ensureCandidateProfileLive } from "@/lib/data/supabase/live-db";
import {
  DEFAULT_CONSENT_VERSION,
  PENDING_CONSENT_KEY,
  PENDING_FULL_NAME_KEY,
  resolvePostLoginPath,
} from "@/lib/rules/auth-routing";
import { useDemoStore } from "@/lib/store/demo-store";

export default function AuthCallbackPage() {
  const router = useRouter();
  const { refreshLiveData } = useDemoStore();
  const [status, setStatus] = useState<"checking" | "ok" | "error">("checking");
  const [message, setMessage] = useState("Verifying your sign-in session...");

  useEffect(() => {
    let active = true;

    async function completeAuth() {
      const parsedHash = parseSupabaseAuthHash(window.location.hash);
      const queryParams = new URLSearchParams(window.location.search);

      const errorDesc =
        parsedHash.errorDescription ?? queryParams.get("error_description");
      if (errorDesc) {
        if (!active) return;
        setStatus("error");
        setMessage(errorDesc);
        return;
      }

      const accessToken = parsedHash.accessToken;
      if (!accessToken) {
        if (!active) return;
        setStatus("error");
        setMessage(
          "No active session token found in callback URL. Open the sign-in link from your email again.",
        );
        return;
      }

      try {
        const user = await getAuthenticatedUser(accessToken);
        if (!user) {
          throw new Error("Could not verify your Supabase Auth session.");
        }

        const recruiter = await getRecruiterByAuthToken(accessToken);
        storeLiveSession({
          accessToken,
          refreshToken: parsedHash.refreshToken,
          expiresAt: parsedHash.expiresAt,
        });
        setStoredRoleHint(recruiter ? "recruiter" : "candidate");

        // Self-onboard candidates automatically (creates/claims candidates row + consent_records)
        if (!recruiter) {
          const pendingConsent =
            window.sessionStorage.getItem(PENDING_CONSENT_KEY) ??
            DEFAULT_CONSENT_VERSION;
          const pendingName =
            window.sessionStorage.getItem(PENDING_FULL_NAME_KEY) ?? undefined;
          try {
            await ensureCandidateProfileLive(accessToken, {
              fullName: pendingName,
              consentVersion: pendingConsent,
            });
          } finally {
            window.sessionStorage.removeItem(PENDING_CONSENT_KEY);
            window.sessionStorage.removeItem(PENDING_FULL_NAME_KEY);
          }
        }

        await refreshLiveData();

        if (!active) return;
        setStatus("ok");
        setMessage(
          recruiter
            ? `Welcome back, ${recruiter.fullName}. Opening recruiter dashboard...`
            : "Candidate profile ready! Opening your portal...",
        );

        window.setTimeout(() => {
          router.replace(resolvePostLoginPath(Boolean(recruiter)));
        }, 700);
      } catch (err) {
        if (!active) return;
        setStatus("error");
        setMessage(
          err instanceof Error ? err.message : "Authentication verification failed.",
        );
      }
    }

    completeAuth();
    return () => {
      active = false;
    };
  }, [router, refreshLiveData]);

  return (
    <div className="mx-auto max-w-md py-12">
      <Card>
        <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
          {status === "checking" ? (
            <Loader2 className="h-8 w-8 animate-spin text-brand-teal" />
          ) : status === "ok" ? (
            <CheckCircle2 className="h-8 w-8 text-emerald-600" />
          ) : (
            <AlertTriangle className="h-8 w-8 text-rose-600" />
          )}
          <h1 className="text-lg font-semibold text-slate-900">
            {status === "checking"
              ? "Completing sign-in"
              : status === "ok"
                ? "Sign-in verified"
                : "Sign-in incomplete"}
          </h1>
          <p className="text-xs text-muted-foreground">{message}</p>
          {status === "error" ? (
            <Link
              href="/login"
              className="mt-2 inline-flex h-9 items-center rounded-md bg-brand-navy px-4 text-xs font-medium text-white hover:bg-brand-navy/90"
            >
              Back to sign in
            </Link>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
