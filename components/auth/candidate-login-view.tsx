"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Loader2,
  Mail,
  ShieldCheck,
  UserRound,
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
import {
  DEFAULT_CONSENT_VERSION,
  PENDING_CONSENT_KEY,
  PENDING_FULL_NAME_KEY,
} from "@/lib/rules/auth-routing";
import { useDemoStore } from "@/lib/store/demo-store";

export function CandidateLoginView() {
  const {
    liveStatus,
    liveIsRecruiter,
    liveUserEmail,
    signOutLive,
    signInPortal,
    pushToast,
  } = useDemoStore();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [consentChecked, setConsentChecked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isLiveSupabase = DATA_SOURCE === "supabase";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const callbackUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/auth/callback/`
      : "/auth/callback/";

  const stashOnboardingContext = () => {
    if (typeof window === "undefined") return;
    window.sessionStorage.setItem(PENDING_CONSENT_KEY, DEFAULT_CONSENT_VERSION);
    if (fullName.trim()) {
      window.sessionStorage.setItem(PENDING_FULL_NAME_KEY, fullName.trim());
    } else {
      window.sessionStorage.removeItem(PENDING_FULL_NAME_KEY);
    }
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSent(false);

    if (!consentChecked) {
      setError("Please accept the privacy consent checkbox to continue.");
      return;
    }

    if (!isLiveSupabase) {
      signInPortal("email");
      window.location.href = "/portal/";
      return;
    }

    stashOnboardingContext();
    setLoading(true);
    const result = await sendMagicLinkOtp(email, callbackUrl);
    setLoading(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    setSent(true);
    pushToast({
      title: "Sign-in link sent",
      description: `Open the email sent to ${email.trim()} to enter your Candidate Portal.`,
      variant: "success",
    });
  };

  const handleGoogleSignIn = () => {
    setError(null);
    if (!consentChecked) {
      setError("Please accept the privacy consent checkbox to continue.");
      return;
    }
    if (!isLiveSupabase || !supabaseUrl) {
      signInPortal("google");
      window.location.href = "/portal/";
      return;
    }
    stashOnboardingContext();
    window.location.href = buildGoogleOAuthUrl(supabaseUrl, callbackUrl);
  };

  if (isLiveSupabase && liveStatus === "loading") {
    return (
      <div className="mx-auto flex max-w-md items-center justify-center gap-2 rounded-xl border border-border bg-white p-10 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-emerald-700" />
        Checking your candidate session...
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
                {liveIsRecruiter ? "Recruiter" : "Candidate"}
              </span>
            </CardTitle>
            <CardDescription>
              Active session{liveUserEmail ? ` for ${liveUserEmail}` : ""}.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2.5">
            <Link
              href={liveIsRecruiter ? "/dashboard" : "/portal"}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              {liveIsRecruiter ? "Go to dashboard" : "Open candidate portal"}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/jobs"
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Briefcase className="h-4 w-4" />
              Browse open jobs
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
      {/* Standalone Candidate Header */}
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-md">
          <UserRound className="h-6 w-6" />
        </div>
        <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-emerald-700">
          Right Advisors • Candidate Portal
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-[-0.025em] text-slate-900">
          Candidate sign in &amp; sign up
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Create your profile, upload your resume securely, apply to open roles,
          and track every stage in real time.
        </p>
      </div>

      {/* Role switcher pill */}
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-slate-100/90 p-1 text-xs font-semibold">
        <span className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-white text-emerald-800 shadow-sm ring-1 ring-slate-200">
          <UserRound className="h-3.5 w-3.5" />
          Candidate
        </span>
        <Link
          href="/login"
          className="flex h-8 items-center justify-center gap-1.5 rounded-lg text-slate-600 transition-colors hover:bg-white/60 hover:text-brand-navy"
        >
          <Briefcase className="h-3.5 w-3.5" />
          Recruiter
        </Link>
      </div>

      <Card className="overflow-hidden">
        <div className="h-[3px] w-full bg-gradient-to-r from-emerald-600 via-teal-500 to-brand-sky" />
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-2 text-lg">
            <span>{isLiveSupabase ? "Continue as candidate" : "Demo candidate login"}</span>
            <span
              className={
                isLiveSupabase
                  ? "rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700"
                  : "rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800"
              }
            >
              {isLiveSupabase ? "Private & RLS" : "Mock Mode"}
            </span>
          </CardTitle>
          <CardDescription>
            No password needed — sign in securely with Google or a one-time
            email link.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Mandatory DPDP / GDPR consent */}
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-slate-50/80 p-3 text-xs leading-relaxed text-slate-700">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => {
                setConsentChecked(e.target.checked);
                if (e.target.checked) setError(null);
              }}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>
              I consent to Right Advisors storing my profile and resume to match
              me with open jobs{" "}
              <span className="font-mono text-[11px] text-slate-500">
                ({DEFAULT_CONSENT_VERSION})
              </span>
              .
            </span>
          </label>

          <Button
            type="button"
            variant="accent"
            disabled={!consentChecked}
            onClick={handleGoogleSignIn}
            className="w-full"
          >
            <ShieldCheck className="h-4 w-4" />
            {isLiveSupabase
              ? "Continue with Google"
              : "Continue with Google (demo)"}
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
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full name (optional for returning candidates)"
              aria-label="Full name"
            />
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              aria-label="Email address"
            />
            <Button
              type="submit"
              variant="outline"
              disabled={!consentChecked || loading || !email.trim()}
              className="w-full"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Mail className="h-4 w-4" />
              )}
              {loading ? "Sending sign-in link..." : "Send candidate sign-in link"}
            </Button>
          </form>

          {!consentChecked ? (
            <p className="text-center text-[11px] text-amber-700">
              Accept the consent box above to unlock candidate sign-in.
            </p>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {error}
            </p>
          ) : null}

          {sent ? (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Check your inbox! Opening the link automatically creates your
                private candidate profile and takes you to <strong>/portal</strong>.
              </span>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-[11px] text-muted-foreground">
            <Link href="/jobs" className="font-semibold text-brand-sky hover:underline">
              Browse open jobs →
            </Link>
            <Link href="/login" className="font-semibold text-brand-navy hover:underline">
              Recruiter sign-in →
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
