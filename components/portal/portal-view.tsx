"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  FileText,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { validateResumeUpload } from "@/lib/rules/privacy";
import { STAGE_META } from "@/lib/rules/stages";
import { useDemoStore } from "@/lib/store/demo-store";
import type { Stage } from "@/lib/types";
import { cn, formatShortDate } from "@/lib/utils";

const PROGRESS_STEPS: Stage[] = [
  "sourced",
  "screened",
  "submitted",
  "client_shortlisted",
  "interview",
  "offer",
  "joined",
];

export function PortalView() {
  const {
    db,
    isLiveSupabase,
    liveStatus,
    liveUserEmail,
    liveIsRecruiter,
    portalSession,
    myApplications: storeMyApplications,
    ensureCandidateSelfProfile,
    signInPortal,
    signOutPortal,
    signOutLive,
    createCandidate,
    uploadCandidateResume,
    updateCandidateProfile,
    pushToast,
  } = useDemoStore();

  const candidate =
    db.candidates.find((c) => c.id === portalSession.candidateId) ??
    db.candidates[0];
  const myApplications = storeMyApplications;

  const [consentChecked, setConsentChecked] = useState(false);
  const [emailInput, setEmailInput] = useState("meera.krishnan@example.demo");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formState, setFormState] = useState({
    fullName: candidate?.fullName ?? "",
    currentRole: candidate?.currentRole ?? "",
    city: candidate?.city ?? "",
    noticeDays: String(candidate?.noticeDays ?? 30),
    expectedCtc: candidate?.expectedCtc ?? "",
    skillsText: candidate?.skills.join(", ") ?? "",
  });

  const ensuredRef = useRef(false);
  useEffect(() => {
    if (
      !isLiveSupabase ||
      liveStatus !== "connected" ||
      liveIsRecruiter ||
      candidate ||
      ensuredRef.current
    ) {
      return;
    }
    ensuredRef.current = true;
    void ensureCandidateSelfProfile(portalSession.consentVersion);
  }, [
    isLiveSupabase,
    liveStatus,
    liveIsRecruiter,
    candidate,
    ensureCandidateSelfProfile,
    portalSession.consentVersion,
  ]);

  useEffect(() => {
    if (!candidate) return;
    setFormState({
      fullName: candidate.fullName,
      currentRole: candidate.currentRole,
      city: candidate.city,
      noticeDays: String(candidate.noticeDays),
      expectedCtc: candidate.expectedCtc,
      skillsText: candidate.skills.join(", "),
    });
  }, [candidate]);

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    setUploadError(null);

    const check = validateResumeUpload({
      fileName: file.name,
      mimeType: file.type || undefined,
      sizeBytes: file.size,
    });
    if (!check.ok) {
      setUploadError(check.error);
      return;
    }

    if (isLiveSupabase) {
      if (!consentChecked) {
        setUploadError(
          "Please accept the consent checkbox before uploading your resume.",
        );
        return;
      }
      if (!candidate) {
        setUploadError(
          "Save your basic profile details below first so we can link your resume.",
        );
        return;
      }

      setUploading(true);
      const res = await uploadCandidateResume(
        candidate.id,
        file,
        consentChecked,
      );
      setUploading(false);

      if (!res.ok) {
        setUploadError(res.error ?? "Resume upload failed.");
        return;
      }

      setUploadedFileName(res.fileName ?? file.name);
      setSavedConfirmed(false);
      return;
    }

    setUploading(true);
    setUploadedFileName(file.name);
    window.setTimeout(() => {
      setUploading(false);
      pushToast({
        title: "Resume parsed (simulated)",
        description: `Review the AI-extracted fields for ${file.name} and click Save profile.`,
        variant: "success",
      });
    }, 900);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);

    const fullName = formState.fullName.trim();
    if (!fullName) {
      setSaveError("Please enter your full name before saving.");
      return;
    }

    const skills = formState.skillsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    // Update existing candidate (mock or live Supabase)
    if (candidate) {
      setSaving(true);
      updateCandidateProfile(candidate.id, {
        fullName,
        currentRole: formState.currentRole.trim() || candidate.currentRole,
        city: formState.city.trim() || candidate.city,
        noticeDays: Math.max(0, Number(formState.noticeDays) || 0),
        expectedCtc: formState.expectedCtc.trim() || candidate.expectedCtc,
        skills: skills.length > 0 ? skills : candidate.skills,
        ...(uploadedFileName ? { fileName: uploadedFileName } : {}),
      });
      setSaving(false);
      setSavedConfirmed(true);
      return;
    }

    // No candidate exists yet in live Supabase DB — create a new record directly!
    if (isLiveSupabase) {
      if (liveStatus !== "connected") {
        const msg = "Sign in at /login first to save profiles to Supabase.";
        setSaveError(msg);
        pushToast({
          title: "Sign in required",
          description: msg,
          variant: "warning",
        });
        return;
      }

      const defaultJobId = db.jobs[0]?.id;
      if (!defaultJobId) {
        setSaveError("Create at least one job on the Dashboard first.");
        return;
      }

      const safeEmail =
        emailInput.trim() && emailInput.includes("@")
          ? emailInput.trim().toLowerCase()
          : `${fullName.toLowerCase().replace(/[^a-z0-9]+/g, ".") || "candidate"}@example.demo`;

      setSaving(true);
      const res = await createCandidate({
        jobId: defaultJobId,
        fullName,
        email: safeEmail,
        phone: "",
        city: formState.city.trim(),
        currentTitle: formState.currentRole.trim(),
        expMonths: 0,
        noticeDays: Math.max(0, Number(formState.noticeDays) || 0),
        expectedCtc: formState.expectedCtc.trim(),
        skills,
      });
      setSaving(false);

      if (!res.ok) {
        setSaveError(res.error ?? "Could not save profile to Supabase.");
        pushToast({
          title: "Save failed",
          description: res.error ?? "Could not save profile to Supabase.",
          variant: "error",
        });
        return;
      }

      setSavedConfirmed(true);
      return;
    }

    setSaveError("No sample candidate loaded. Click Reset sample data in the sidebar.");
  };

  // Unauthenticated view (real Supabase Auth link in live mode; mocked demo sign-up in Stage A)
  if (isLiveSupabase ? liveStatus !== "connected" : !portalSession.signedIn) {
    return (
      <div className="mx-auto max-w-md space-y-5 py-4">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-teal">
            Candidate portal
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Keep your profile &amp; application status updated
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Upload your resume, confirm AI-extracted details, and track every
            stage of your application.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sign up or continue</CardTitle>
            <CardDescription>
              {isLiveSupabase
                ? "Sign in with Google or an email magic link via Supabase Auth."
                : "Mocked authentication for Stage A (Google / magic link runs live when DATA_SOURCE=supabase)."}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Mandatory consent checkbox */}
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-teal focus:ring-brand-teal"
              />
              <span>
                I consent to Right Advisors storing my profile and resume to
                match me with relevant job opportunities{" "}
                <span className="font-mono text-[11px] text-slate-500">
                  ({portalSession.consentVersion})
                </span>
                .
              </span>
            </label>

            {isLiveSupabase ? (
              <Link
                href={consentChecked ? "/portal/login" : "#"}
                aria-disabled={!consentChecked}
                onClick={(e) => {
                  if (!consentChecked) e.preventDefault();
                }}
                className={cn(
                  "inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white shadow-sm transition-colors",
                  consentChecked
                    ? "hover:bg-emerald-800"
                    : "cursor-not-allowed opacity-50",
                )}
              >
                <LogIn className="h-4 w-4" />
                Continue to candidate sign-in
              </Link>
            ) : (
              <>
                <Button
                  type="button"
                  variant="default"
                  disabled={!consentChecked}
                  onClick={() => signInPortal("google")}
                  className="w-full"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Continue with Google (demo)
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

                <div className="space-y-2">
                  <Input
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="you@example.com"
                    aria-label="Email address"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!consentChecked || !emailInput.trim()}
                    onClick={() => signInPortal("email")}
                    className="w-full"
                  >
                    <Mail className="h-4 w-4" />
                    Send magic link (demo)
                  </Button>
                </div>
              </>
            )}

            {!consentChecked ? (
              <p className="text-center text-[11px] text-amber-700">
                Please accept the consent checkbox to continue.
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-teal">
            Candidate portal (mobile-first)
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
            Welcome, {candidate?.fullName ?? "Candidate"}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {isLiveSupabase
              ? `Signed in via Supabase${liveUserEmail ? ` (${liveUserEmail})` : ""} • Consent policy: ${portalSession.consentVersion}`
              : (
                <>
                  Consent recorded:{" "}
                  <span className="font-mono">{portalSession.consentVersion}</span>
                  {portalSession.consentGivenAt
                    ? ` • ${formatShortDate(portalSession.consentGivenAt)}`
                    : ""}
                </>
              )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/jobs"
            className="inline-flex h-8 items-center justify-center rounded-lg border border-border bg-white px-3 text-xs font-semibold text-brand-navy shadow-sm transition-colors hover:bg-blue-50"
          >
            Browse open jobs →
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={isLiveSupabase ? signOutLive : signOutPortal}
          >
            <LogOut className="h-3.5 w-3.5" />
            {isLiveSupabase ? "Sign out" : "Sign out (demo)"}
          </Button>
        </div>
      </div>

      {/* My applications */}
      <Card>
        <CardHeader className="flex flex-col gap-2 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>My applications ({myApplications.length})</CardTitle>
            <CardDescription>
              {isLiveSupabase
                ? "Live status synced with the recruiter pipeline board."
                : "Live status synced with the recruiter pipeline board in memory."}
            </CardDescription>
          </div>
          <Link
            href="/jobs/?tab=applied"
            className="text-xs font-semibold text-brand-navy hover:underline"
          >
            View Applied Jobs →
          </Link>
        </CardHeader>
        <CardContent className="space-y-4 p-5">
          {myApplications.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 p-5 text-center text-xs text-muted-foreground">
              You have not applied to any roles yet. Click{" "}
              <Link href="/jobs" className="font-semibold text-brand-navy hover:underline">
                Browse open jobs
              </Link>{" "}
              to get started.
            </p>
          ) : myApplications.map((app) => {
            const currentIdx = PROGRESS_STEPS.indexOf(app.stage);
            const isTerminalNegative =
              app.stage === "rejected" || app.stage === "withdrawn";

            return (
              <div
                key={app.id}
                className="rounded-xl border border-border bg-slate-50/50 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {app.jobTitle}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {app.clientName}
                      {app.location ? ` • ${app.location}` : ""} • Updated{" "}
                      {formatShortDate(app.stageEnteredAt)}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                      STAGE_META[app.stage].badgeClass,
                    )}
                  >
                    {STAGE_META[app.stage].label}
                  </span>
                </div>

                {/* Progress bar */}
                {!isTerminalNegative ? (
                  <div className="mt-4 overflow-x-auto pb-1">
                    <div className="grid min-w-[460px] grid-cols-7 items-start">
                      {PROGRESS_STEPS.map((step, idx) => {
                        const done = idx <= currentIdx;
                        return (
                          <div key={step} className="flex flex-col items-center gap-1.5">
                            <div className="flex h-6 w-full items-center">
                              <div
                                className={cn(
                                  "h-1 flex-1",
                                  idx === 0
                                    ? "bg-transparent"
                                    : idx <= currentIdx
                                      ? "bg-brand-teal"
                                      : "bg-slate-200",
                                )}
                              />
                              <span
                                className={cn(
                                  "relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                                  done
                                    ? "bg-brand-teal text-white"
                                    : "bg-slate-200 text-slate-500",
                                )}
                              >
                                {idx + 1}
                              </span>
                              <div
                                className={cn(
                                  "h-1 flex-1",
                                  idx === PROGRESS_STEPS.length - 1
                                    ? "bg-transparent"
                                    : idx < currentIdx
                                      ? "bg-brand-teal"
                                      : "bg-slate-200",
                                )}
                              />
                            </div>
                            <span
                              className={cn(
                                "text-[10px] font-medium",
                                idx === currentIdx
                                  ? "text-brand-navy"
                                  : "text-slate-500",
                              )}
                            >
                              {STAGE_META[step].shortLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Upload resume + review parsed details */}
      <Card>
        <CardHeader className="border-b border-border pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Resume &amp; profile details</CardTitle>
              <CardDescription className="mt-1">
                Upload a PDF/DOCX (≤ 5 MB) and review extracted fields before
                saving.
              </CardDescription>
            </div>
            {candidate?.parsedResume.confirmed || savedConfirmed ? (
              <Badge variant="success">
                <CheckCircle2 className="h-3 w-3" />
                Verified
              </Badge>
            ) : (
              <Badge variant="warning">
                <Sparkles className="h-3 w-3" />
                AI-extracted — confirm
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-5 p-5">
          {/* Live consent confirmation required prior to private Storage upload */}
          {isLiveSupabase ? (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => {
                  setConsentChecked(e.target.checked);
                  if (e.target.checked) setUploadError(null);
                }}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-teal focus:ring-brand-teal"
              />
              <span>
                I record explicit consent to store this resume in the private{" "}
                <span className="font-mono text-[11px]">resumes</span> bucket{" "}
                <span className="font-mono text-[11px] text-slate-500">
                  ({portalSession.consentVersion})
                </span>
                .
              </span>
            </label>
          ) : null}

          {/* Upload box */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="sr-only"
              onChange={(e) => {
                void handleFileSelected(e.target.files?.[0] ?? null);
                e.currentTarget.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-7 text-center transition-colors hover:border-brand-teal hover:bg-teal-50/30"
            >
              {uploading ? (
                <Loader2 className="h-7 w-7 animate-spin text-brand-teal" />
              ) : (
                <UploadCloud className="h-7 w-7 text-brand-navy" />
              )}
              <p className="mt-2 text-sm font-semibold text-slate-900">
                {uploading
                  ? isLiveSupabase
                    ? "Uploading to private Supabase Storage..."
                    : "Parsing resume (simulated)..."
                  : "Click to upload resume (PDF or DOCX)"}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Max 5 MB • Private bucket with short-lived signed URLs
              </p>
              {(uploadedFileName ?? candidate?.parsedResume.fileName) ? (
                <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-700 ring-1 ring-slate-200">
                  <FileText className="h-3.5 w-3.5 text-brand-teal" />
                  {uploadedFileName ?? candidate?.parsedResume.fileName}
                </span>
              ) : null}
            </button>
            {uploadError ? (
              <p className="mt-2 text-xs font-medium text-rose-600">
                {uploadError}
              </p>
            ) : null}
          </div>

          {/* Editable parsed fields form */}
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="portal-name"
                  className="text-xs font-medium text-slate-700"
                >
                  Full name
                </label>
                <Input
                  id="portal-name"
                  value={formState.fullName}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, fullName: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="portal-role"
                  className="text-xs font-medium text-slate-700"
                >
                  Current role
                </label>
                <Input
                  id="portal-role"
                  value={formState.currentRole}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, currentRole: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="portal-city"
                  className="text-xs font-medium text-slate-700"
                >
                  Current city
                </label>
                <Input
                  id="portal-city"
                  value={formState.city}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, city: e.target.value }))
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="portal-notice"
                    className="text-xs font-medium text-slate-700"
                  >
                    Notice (days)
                  </label>
                  <Input
                    id="portal-notice"
                    type="number"
                    min={0}
                    value={formState.noticeDays}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        noticeDays: e.target.value,
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="portal-ctc"
                    className="text-xs font-medium text-slate-700"
                  >
                    Expected pay
                  </label>
                  <Input
                    id="portal-ctc"
                    value={formState.expectedCtc}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        expectedCtc: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="portal-skills"
                className="text-xs font-medium text-slate-700"
              >
                Skills (comma-separated)
              </label>
              <Input
                id="portal-skills"
                value={formState.skillsText}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, skillsText: e.target.value }))
                }
              />
            </div>

            {saveError ? (
              <p
                role="alert"
                className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {saveError}
              </p>
            ) : null}

            <div className="flex items-center justify-end gap-3">
              {savedConfirmed && !saveError ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Profile confirmed &amp; saved
                </span>
              ) : null}
              <Button type="submit" variant="accent" disabled={saving}>
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                {saving ? "Saving..." : "Confirm & save profile"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
