"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock,
  Languages,
  MapPin,
  Pencil,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  XCircle,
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
import { useDemoStore } from "@/lib/store/demo-store";
import type { ShortlistDecision } from "@/lib/types";
import {
  cn,
  formatDateTime,
  formatExperience,
  formatShortDate,
  getInitials,
} from "@/lib/utils";

interface ShortlistViewProps {
  routeToken: string;
}

export function ShortlistView({ routeToken }: ShortlistViewProps) {
  const {
    db,
    setRole,
    activeShortlistToken,
    setActiveShortlistToken,
    submitShortlistDecisions,
    pushToast,
  } = useDemoStore();

  // Prefer the active in-memory shortlist (so newly created shortlists on static export render seamlessly)
  const shortlist = useMemo(() => {
    return (
      db.shortlists.find((s) => s.token === activeShortlistToken) ??
      db.shortlists.find((s) => s.token === routeToken) ??
      db.shortlists[0]
    );
  }, [db.shortlists, activeShortlistToken, routeToken]);

  const [drafts, setDrafts] = useState<
    Record<string, { decision: ShortlistDecision; comment: string }>
  >({});
  const [editingIds, setEditingIds] = useState<Set<string>>(new Set());
  const [submittedBanner, setSubmittedBanner] = useState(false);

  useEffect(() => {
    if (!shortlist) return;
    const next: Record<string, { decision: ShortlistDecision; comment: string }> =
      {};
    for (const item of shortlist.items) {
      next[item.applicationId] = {
        decision: item.decision,
        comment: item.comment,
      };
    }
    setDrafts(next);
    setEditingIds(new Set());
  }, [shortlist]);

  if (!shortlist) {
    return (
      <Card className="mx-auto max-w-2xl">
        <CardContent className="p-10 text-center">
          <XCircle className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-3 text-xl font-bold text-slate-900">
            Shortlist link expired or invalid
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Please contact your Right Advisors recruiter for a fresh link.
          </p>
          <Link
            href="/dashboard"
            className="mt-5 inline-flex h-9 items-center gap-2 rounded-md bg-brand-navy px-4 text-sm font-medium text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to dashboard
          </Link>
        </CardContent>
      </Card>
    );
  }

  const job = db.jobs.find((j) => j.id === shortlist.jobId);
  const client = job ? db.clients.find((c) => c.id === job.clientId) : undefined;

  const decidedCount = Object.values(drafts).filter(
    (d) => d.decision !== "pending",
  ).length;
  const acceptedCount = Object.values(drafts).filter(
    (d) => d.decision === "accepted",
  ).length;
  const rejectedCount = Object.values(drafts).filter(
    (d) => d.decision === "rejected",
  ).length;

  const submittedCount = shortlist.items.filter(
    (item) => Boolean(item.decidedAt) && item.decision !== "pending",
  ).length;

  const unsavedItemsCount = shortlist.items.filter((item) => {
    const draft = drafts[item.applicationId];
    if (!draft) return false;
    return (
      draft.decision !== item.decision ||
      draft.comment.trim() !== item.comment.trim()
    );
  }).length;

  const hasUnsavedChanges = unsavedItemsCount > 0;

  const enableEdit = (applicationId: string) => {
    setEditingIds((prev) => new Set(prev).add(applicationId));
  };

  const setDecision = (applicationId: string, decision: ShortlistDecision) => {
    setSubmittedBanner(false);
    setDrafts((prev) => ({
      ...prev,
      [applicationId]: {
        decision,
        comment: prev[applicationId]?.comment ?? "",
      },
    }));
  };

  const setComment = (applicationId: string, comment: string) => {
    setSubmittedBanner(false);
    setDrafts((prev) => ({
      ...prev,
      [applicationId]: {
        decision: prev[applicationId]?.decision ?? "pending",
        comment,
      },
    }));
  };

  const handleSubmit = () => {
    if (decidedCount === 0) {
      pushToast({
        title: "No decisions selected yet",
        description: "Mark at least one candidate as Accept or Reject before submitting.",
        variant: "warning",
      });
      return;
    }

    if (!hasUnsavedChanges) {
      pushToast({
        title: "Already submitted",
        description: "All selected decisions are already saved and synced to the recruiter board.",
        variant: "default",
      });
      return;
    }

    const updates = shortlist.items.map((item) => ({
      applicationId: item.applicationId,
      decision: drafts[item.applicationId]?.decision ?? "pending",
      comment: drafts[item.applicationId]?.comment ?? "",
    }));

    submitShortlistDecisions(shortlist.token, updates);
    setEditingIds(new Set());
    setSubmittedBanner(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
    pushToast({
      title: "Client feedback submitted",
      description: `${acceptedCount} accepted → Client shortlisted • ${rejectedCount} rejected → Rejected.`,
      variant: "success",
    });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Top context bar for demo navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={job ? `/jobs/${job.id}` : "/dashboard"}
          onClick={() => setRole("recruiter")}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-brand-navy"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to recruiter board
        </Link>

        {db.shortlists.length > 1 ? (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">Shortlist:</span>
            <select
              value={shortlist.token}
              onChange={(e) => setActiveShortlistToken(e.target.value)}
              aria-label="Switch demo shortlist"
              className="h-7 rounded-md border border-border bg-white px-2 text-xs font-mono text-slate-700"
            >
              {db.shortlists.map((s) => (
                <option key={s.id} value={s.token}>
                  {s.token} ({s.items.length})
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      {/* Client-facing header */}
      <Card className="overflow-hidden border-violet-200/80">
        <div className="bg-gradient-to-r from-brand-navy to-slate-800 px-6 py-5 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-slate-100">
              <ShieldCheck className="h-3.5 w-3.5 text-teal-300" />
              Secure shortlist link • No login required
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-slate-300">
              <Clock className="h-3.5 w-3.5" />
              Expires {formatShortDate(shortlist.expiresAt)}
            </span>
          </div>

          <h1 className="mt-3 text-xl font-bold tracking-tight sm:text-2xl">
            {job?.title ?? "Candidate Shortlist"}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1 font-medium text-white">
              <Building2 className="h-3.5 w-3.5" />
              {client?.name ?? "Client"} ({client?.contactName})
            </span>
            {job ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {job.location}
              </span>
            ) : null}
            <span>{shortlist.items.length} shortlisted candidates</span>
          </div>
        </div>

        <CardContent className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 px-6 py-3 text-xs text-slate-600">
          <span>
            <strong>Privacy filter active:</strong> Showing permitted fields only
            (phone numbers, personal email, and internal recruiter notes are hidden).
          </span>
          <span className="font-mono text-[11px] text-slate-500">
            /s/{shortlist.token}
          </span>
        </CardContent>
      </Card>

      {/* Submitted confirmation banner */}
      {submittedBanner ? (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="text-sm font-semibold text-emerald-950">
                Feedback saved for {shortlist.items.length} candidate(s)
              </p>
              <p className="mt-0.5 text-xs text-emerald-800">
                {acceptedCount} accepted (moved to{" "}
                <strong>Client shortlisted</strong>) • {rejectedCount} rejected
                (moved to <strong>Rejected</strong>). Board and timelines are updated.
              </p>
            </div>
          </div>
          {job ? (
            <Link
              href={`/jobs/${job.id}`}
              onClick={() => setRole("recruiter")}
              className="inline-flex h-8 shrink-0 items-center justify-center rounded-md bg-emerald-700 px-3 text-xs font-medium text-white hover:bg-emerald-800"
            >
              See decisions on board →
            </Link>
          ) : null}
        </div>
      ) : null}

      {/* Candidate review cards */}
      <div className="space-y-4">
        {shortlist.items.map((item) => {
          const app = db.applications.find((a) => a.id === item.applicationId);
          const candidate = app
            ? db.candidates.find((c) => c.id === app.candidateId)
            : undefined;
          if (!candidate) return null;

          const draft = drafts[item.applicationId] ?? {
            decision: item.decision,
            comment: item.comment,
          };

          const isDirty =
            draft.decision !== item.decision ||
            draft.comment.trim() !== item.comment.trim();
          const isSubmitted =
            Boolean(item.decidedAt) && item.decision !== "pending";
          const isLocked =
            isSubmitted && !isDirty && !editingIds.has(item.applicationId);

          return (
            <Card
              key={item.applicationId}
              className={cn(
                "transition-all",
                isLocked && item.decision === "accepted" &&
                  "border-emerald-300 bg-emerald-50/25",
                isLocked && item.decision === "rejected" &&
                  "border-rose-300 bg-rose-50/25",
                !isLocked && draft.decision === "accepted" &&
                  "border-dashed border-emerald-400 ring-1 ring-emerald-200",
                !isLocked && draft.decision === "rejected" &&
                  "border-dashed border-rose-400 ring-1 ring-rose-200",
              )}
            >
              {/* Status bar showing Pending vs Unsaved Draft vs Submitted */}
              <div
                className={cn(
                  "flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b px-5 py-2 text-xs font-medium",
                  isLocked && item.decision === "accepted"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : isLocked && item.decision === "rejected"
                      ? "border-rose-200 bg-rose-50 text-rose-800"
                      : isDirty && draft.decision !== "pending"
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : "border-slate-100 bg-slate-50/80 text-slate-500",
                )}
              >
                <div className="flex items-center gap-1.5">
                  {isLocked ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        Submitted:{" "}
                        <strong className="capitalize">{item.decision}</strong>
                        {item.decidedAt
                          ? ` • ${formatDateTime(item.decidedAt)}`
                          : ""}
                      </span>
                    </>
                  ) : isDirty && draft.decision !== "pending" ? (
                    <>
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        Unsaved draft:{" "}
                        <strong className="capitalize">{draft.decision}</strong>{" "}
                        — click <strong>Submit decisions</strong> below to send
                      </span>
                    </>
                  ) : (
                    <span>Pending your review</span>
                  )}
                </div>

                {isLocked ? (
                  <button
                    type="button"
                    onClick={() => enableEdit(item.applicationId)}
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-white/80"
                  >
                    <Pencil className="h-3 w-3" />
                    Change decision
                  </button>
                ) : null}
              </div>

              <CardHeader className="pb-3 pt-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-sm font-bold text-brand-navy">
                      {getInitials(candidate.fullName)}
                    </div>
                    <div>
                      <CardTitle className="text-lg">
                        {candidate.fullName}
                      </CardTitle>
                      <CardDescription className="mt-0.5 text-slate-600">
                        {candidate.currentRole} •{" "}
                        {formatExperience(candidate.expMonths)} experience •{" "}
                        {candidate.city}
                      </CardDescription>
                    </div>
                  </div>

                  {/* Accept / Reject toggle buttons (or locked pill once submitted) */}
                  {isLocked ? (
                    <Badge
                      variant={
                        item.decision === "accepted" ? "success" : "destructive"
                      }
                      className="shrink-0 px-3 py-1 text-xs font-semibold"
                    >
                      {item.decision === "accepted" ? (
                        <ThumbsUp className="h-3.5 w-3.5" />
                      ) : (
                        <ThumbsDown className="h-3.5 w-3.5" />
                      )}
                      {item.decision === "accepted"
                        ? "Sent: Accepted"
                        : "Sent: Rejected"}
                    </Badge>
                  ) : (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDecision(item.applicationId, "accepted")}
                        className={cn(
                          "inline-flex h-9 items-center gap-1.5 rounded-md border px-3.5 text-xs font-semibold transition-all",
                          draft.decision === "accepted"
                            ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                            : "border-border bg-white text-slate-700 hover:border-emerald-400 hover:text-emerald-700",
                        )}
                        aria-pressed={draft.decision === "accepted"}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => setDecision(item.applicationId, "rejected")}
                        className={cn(
                          "inline-flex h-9 items-center gap-1.5 rounded-md border px-3.5 text-xs font-semibold transition-all",
                          draft.decision === "rejected"
                            ? "border-rose-600 bg-rose-600 text-white shadow-sm"
                            : "border-border bg-white text-slate-700 hover:border-rose-400 hover:text-rose-700",
                        )}
                        aria-pressed={draft.decision === "rejected"}
                      >
                        <ThumbsDown className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <p className="text-sm leading-relaxed text-slate-700">
                  {candidate.parsedResume.summary}
                </p>

                <div className="flex flex-wrap items-center gap-1.5">
                  {candidate.skills.map((skill) => (
                    <Badge
                      key={skill}
                      variant="secondary"
                      className="font-normal"
                    >
                      {skill}
                    </Badge>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-700 sm:grid-cols-3">
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    <span>Notice: {candidate.noticeDays} days</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Languages className="h-3.5 w-3.5 text-slate-400" />
                    <span className="truncate">
                      {candidate.parsedResume.languages.join(", ")}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <BadgeCheck className="h-3.5 w-3.5 text-brand-teal" />
                    <span className="truncate">
                      {candidate.parsedResume.certifications.join(", ") ||
                        "Degree verified"}
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor={`comment-${item.applicationId}`}
                    className="mb-1 block text-xs font-medium text-slate-600"
                  >
                    Feedback comment {isLocked ? "" : "(optional)"}
                  </label>
                  {isLocked ? (
                    <p className="rounded-md border border-slate-200/80 bg-white/70 px-3 py-2 text-xs text-slate-700">
                      {item.comment.trim() || "No comment added."}
                    </p>
                  ) : (
                    <textarea
                      id={`comment-${item.applicationId}`}
                      rows={2}
                      value={draft.comment}
                      onChange={(e) =>
                        setComment(item.applicationId, e.target.value)
                      }
                      placeholder="e.g. Strong ICU background — schedule clinical round next Tuesday."
                      className="w-full rounded-md border border-input bg-white px-3 py-2 text-xs shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Sticky submit footer */}
      <div className="sticky bottom-4 z-10 flex flex-col gap-3 rounded-xl border border-border bg-white/95 p-4 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <div className="text-xs text-slate-600">
          <span className="font-semibold text-slate-900">
            {submittedCount} of {shortlist.items.length} submitted
          </span>{" "}
          • {acceptedCount} accept • {rejectedCount} reject
          {hasUnsavedChanges ? (
            <span className="ml-2 inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
              {unsavedItemsCount} unsaved
            </span>
          ) : submittedCount > 0 ? (
            <span className="ml-2 inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
              Saved
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {submittedCount > 0 && job ? (
            <Link
              href={`/jobs/${job.id}`}
              onClick={() => setRole("recruiter")}
              className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              See on board →
            </Link>
          ) : null}
          <Button
            variant={hasUnsavedChanges ? "accent" : "outline"}
            onClick={handleSubmit}
            disabled={!hasUnsavedChanges && submittedCount > 0}
            className="w-full sm:w-auto"
          >
            <CheckCircle2 className="h-4 w-4" />
            {hasUnsavedChanges
              ? `Submit decisions (${unsavedItemsCount})`
              : submittedCount > 0
                ? "All changes submitted"
                : "Submit decisions"}
          </Button>
        </div>
      </div>
    </div>
  );
}
