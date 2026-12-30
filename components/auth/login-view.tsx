"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Mail,
  ShieldCheck,
  UserRound,
  Briefcase,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DATA_SOURCE } from "@/lib/data";
import {
  buildGoogleOAuthUrl,
  sendMagicLinkOtp,
} from "@/lib/data/supabase/auth";
import { useDemoStore } from "@/lib/store/demo-store";

export function LoginView() {
  const {
    liveStatus,
    liveIsRecruiter,
    liveUserEmail,
    signOutLive,
    setRole,
    pushToast,
  } = useDemoStore();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isLiveSupabase = DATA_SOURCE === "supabase";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const callbackUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/auth/callback/`
      : "/auth/callback/";

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSent(false);

    if (!isLiveSupabase) {
      setSent(true);
      pushToast({
        title: "Demo mode active",
        description:
          "Set DATA_SOURCE=supabase to send real magic links via Supabase Auth.",
        variant: "default",
      });
      return;
    }

    setLoading(true);
    const result = await sendMagicLinkOtp(email, callbackUrl);
    setLoading(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    setSent(true);
    pushToast({
      title: "Magic link sent",
      description: `Check ${email.trim()} for your sign-in link.`,
      variant: "success",
    });
  };

  const handleGoogleSignIn = () => {
    setError(null);
    if (!isLiveSupabase || !supabaseUrl) {
      pushToast({
        title: "Demo mode active",
        description:
          "Set DATA_SOURCE=supabase and enable Google provider in Supabase Auth.",
        variant: "default",
      });
      return;
    }
    window.location.href = buildGoogleOAuthUrl(supabaseUrl, callbackUrl);
  };

  if (isLiveSupabase && liveStatus === "loading") {
    return (
      <div className="mx-auto flex max-w-md items-center justify-center gap-2 rounded-xl border border-border bg-white p-10 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-brand-navy" />
        Checking your session...
      </div>
    );
  }

  if (isLiveSupabase && liveStatus === "connected") {
    return (
      <div className="mx-auto max-w-md space-y-5 py-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between gap-2 text-lg">
              <span>Already signed in</span>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                Supabase Live
              </span>
            </CardTitle>
            <CardDescription>
              Active session{liveUserEmail ? ` for ${liveUserEmail}` : ""}.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2.5">
            <Link
              href={liveIsRecruiter ? "/dashboard" : "/portal"}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-brand-navy px-4 text-sm font-medium text-white hover:bg-brand-royal"
            >
              {liveIsRecruiter ? "Go to dashboard" : "Open candidate portal"}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Button
              type="button"
              variant="outline"
              onClick={signOutLive}
              className="w-full"
            >
              Sign out
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-5 py-6">
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-teal">
          Right Advisors • Recruiter Workspace
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Recruiter sign in
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {isLiveSupabase
            ? "Recruiters and admins sign in securely via Supabase Auth."
            : "Stage A is running in mock demo mode. Real Auth activates when DATA_SOURCE=supabase."}
        </p>
      </div>

      {/* Standalone role selector */}
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-slate-100/90 p-1 text-xs font-semibold">
        <Link
          href="/portal/login"
          className="flex h-8 items-center justify-center gap-1.5 rounded-lg text-slate-600 transition-colors hover:bg-white/60 hover:text-emerald-800"
        >
          <UserRound className="h-3.5 w-3.5" />
          Candidate
        </Link>
        <span className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-white text-brand-navy shadow-sm ring-1 ring-slate-200">
          <Briefcase className="h-3.5 w-3.5" />
          Recruiter
        </span>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-2 text-lg">
            <span>{isLiveSupabase ? "Live sign-in" : "Stage B login preview"}</span>
            <span
              className={
                isLiveSupabase
                  ? "rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700"
                  : "rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800"
              }
            >
              {isLiveSupabase ? "Supabase Live" : "Mock Mode"}
            </span>
          </CardTitle>
          <CardDescription>
            Clients reviewing a shortlist link never need to sign in.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <Button
            type="button"
            variant="default"
            onClick={handleGoogleSignIn}
            className="w-full"
          >
            <ShieldCheck className="h-4 w-4" />
            Continue with Google
          </Button>

          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-[11px] uppercase">
              <span className="bg-white px-2 text-muted-foreground">
                Or email magic link
              </span>
            </div>
          </div>

          <form onSubmit={handleMagicLink} className="space-y-3">
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              aria-label="Email address"
            />
            <Button
              type="submit"
              variant="outline"
              disabled={loading || !email.trim()}
              className="w-full"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Mail className="h-4 w-4" />
              )}
              {loading ? "Sending magic link..." : "Send magic link"}
            </Button>
          </form>

          {error ? (
            <p
              role="alert"
              className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {error}
            </p>
          ) : null}

          {sent ? (
            <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                {isLiveSupabase
                  ? "Sign-in link sent! Open your inbox to continue."
                  : "Demo preview only — no email sent while DATA_SOURCE=mock."}
              </span>
            </div>
          ) : null}

          {!isLiveSupabase ? (
            <div className="border-t border-border pt-4">
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                Or jump back into Stage A demo
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/dashboard"
                  onClick={() => setRole("recruiter")}
                  className="inline-flex h-9 items-center justify-center gap-1 rounded-md border border-border bg-slate-50 text-xs font-medium text-slate-800 hover:bg-slate-100"
                >
                  Recruiter view
                  <ArrowRight className="h-3 w-3" />
                </Link>
                <Link
                  href="/portal"
                  onClick={() => setRole("candidate")}
                  className="inline-flex h-9 items-center justify-center gap-1 rounded-md border border-border bg-slate-50 text-xs font-medium text-slate-800 hover:bg-slate-100"
                >
                  Candidate view
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
