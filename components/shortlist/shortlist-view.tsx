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
  Loader2,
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
import {
  getPublicShortlistRemote,
  submitShortlistDecisionsRemote,
  type PublicShortlistPayload,
} from "@/lib/data/supabase";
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
    isLiveSupabase,
    liveStatus,
    setRole,
    activeShortlistToken,
    setActiveShortlistToken,
    submitShortlistDecisions,
    pushToast,
  } = useDemoStore();

  const [publicShortlist, setPublicShortlist] =
    useState<PublicShortlistPayload | null>(null);
  const [publicLoading, setPublicLoading] = useState(false);
  const [publicError, setPublicError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // In live mode, honor the URL routeToken first (so shared client links always match the URL).
  // In mock static export mode, prefer activeShortlistToken so newly created in-memory shortlists work on /s/demo-shortlist-01.
  const storeShortlist = useMemo(() => {
    if (isLiveSupabase) {
      return db.shortlists.find((s) => s.token === routeToken) ?? null;
    }
    return (
      db.shortlists.find((s) => s.token === activeShortlistToken) ??
      db.shortlists.find((s) => s.token === routeToken) ??
      db.shortlists[0] ??
      null
    );
  }, [db.shortlists, activeShortlistToken, routeToken, isLiveSupabase]);

  const shouldFetchPublic =
    isLiveSupabase && !storeShortlist && Boolean(routeToken) && liveStatus !== "loading";

  useEffect(() => {
    if (!shouldFetchPublic) return;
    let cancelled = false;
    setPublicLoading(true);
    setPublicError(null);
    getPublicShortlistRemote(routeToken)
      .then((payload) => {
        if (cancelled) return;
        setPublicShortlist(payload);
      })
      .catch((err) => {
        if (cancelled) return;
        setPublicShortlist(null);
        setPublicError(
          err instanceof Error
            ? err.message
            : "Could not load shortlist link.",
        );
      })
      .finally(() => {
        if (!cancelled) setPublicLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [shouldFetchPublic, routeToken]);

  const viewModel = useMemo(() => {
    if (storeShortlist) {
      const job = db.jobs.find((j) => j.id === storeShortlist.jobId);
      const client = job
        ? db.clients.find((c) => c.id === job.clientId)
        : undefined;
      return {
        source: "store" as const,
        token: storeShortlist.token,
        expiresAt: storeShortlist.expiresAt,
        jobId: job?.id ?? null,
        jobTitle: job?.title ?? "Candidate Shortlist",
        jobLocation: job?.location ?? "",
        clientName: client?.name ?? "Client",
        clientContactName: client?.contactName ?? "Reviewer",
        items: storeShortlist.items
          .map((item) => {
            const app = db.applications.find(
              (a) => a.id === item.applicationId,
            );
            const candidate = app
              ? db.candidates.find((c) => c.id === app.candidateId)
              : undefined;
            if (!candidate) return null;
            return {
              applicationId: item.applicationId,
              decision: item.decision,
              comment: item.comment,
              decidedAt: item.decidedAt ?? null,
              candidate: {
                fullName: candidate.fullName,
                currentRole: candidate.currentRole,
                expMonths: candidate.expMonths,
                city: candidate.city,
                noticeDays: candidate.noticeDays,
                skills: candidate.skills,
                languages: candidate.parsedResume.languages,
                certifications: candidate.parsedResume.certifications,
                summary: candidate.parsedResume.summary,
              },
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null),
      };
    }

    if (publicShortlist) {
      return {
        source: "public" as const,
        token: publicShortlist.token,
        expiresAt: publicShortlist.expiresAt,
        jobId: null,
        jobTitle: publicShortlist.job.title,
        jobLocation: publicShortlist.job.location,
        clientName: publicShortlist.client.name,
        clientContactName: publicShortlist.client.contactName,
        items: publicShortlist.items,
      };
    }

    return null;
  }, [storeShortlist, publicShortlist, db.jobs, db.clients, db.applications, db.candidates]);

  const [drafts, setDrafts] = useState<
    Record<string, { decision: ShortlistDecision; comment: string }>
  >({});
  const [editingIds, setEditingIds] = useState<Set<string>>(new Set());
  const [submittedBanner, setSubmittedBanner] = useState(false);

  useEffect(() => {
    if (!viewModel) return;
    const next: Record<string, { decision: ShortlistDecision; comment: string }> =
      {};
    for (const item of viewModel.items) {
      next[item.applicationId] = {
        decision: item.decision,
        comment: item.comment,
      };
    }
    setDrafts(next);
    setEditingIds(new Set());
  }, [viewModel]);

  if (isLiveSupabase && (publicLoading || (liveStatus === "loading" && !viewModel))) {
    return (
      <Card className="mx-auto max-w-2xl">
        <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-brand-teal" />
          <p className="text-sm font-medium text-slate-800">
            Loading secure shortlist...
          </p>
        </CardContent>
      </Card>
    );
  }

  if (!viewModel) {
    return (
      <Card className="mx-auto max-w-2xl">
        <CardContent className="p-10 text-center">
          <XCircle className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-3 text-xl font-bold text-slate-900">
            Shortlist link expired or invalid
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {publicError ??
              "Please contact your Right Advisors recruiter for a fresh link."}
          </p>
          {!isLiveSupabase || liveStatus === "connected" ? (
            <Link
              href="/dashboard"
              className="mt-5 inline-flex h-9 items-center gap-2 rounded-md bg-brand-navy px-4 text-sm font-medium text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to dashboard
            </Link>
          ) : null}
        </CardContent>
      </Card>
    );
  }

  const canSeeRecruiterLinks =
    !isLiveSupabase || (liveStatus === "connected" && Boolean(viewModel.jobId));

  const decidedCount = Object.values(drafts).filter(
    (d) => d.decision !== "pending",
  ).length;
  const acceptedCount = Object.values(drafts).filter(
    (d) => d.decision === "accepted",
  ).length;
  const rejectedCount = Object.values(drafts).filter(
    (d) => d.decision === "rejected",
  ).length;

  const submittedCount = viewModel.items.filter(
    (item) => Boolean(item.decidedAt) && item.decision !== "pending",
  ).length;

  const unsavedItemsCount = viewModel.items.filter((item) => {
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

  const handleSubmit = async () => {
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

    const updates = viewModel.items.map((item) => ({
      applicationId: item.applicationId,
      decision: drafts[item.applicationId]?.decision ?? "pending",
      comment: drafts[item.applicationId]?.comment ?? "",
    }));

    if (viewModel.source === "public") {
      const valid = updates
        .filter(
          (
            u,
          ): u is {
            applicationId: string;
            decision: "accepted" | "rejected";
            comment: string;
          } => u.decision === "accepted" || u.decision === "rejected",
        )
        .map((u) => ({
          applicationId: u.applicationId,
          decision: u.decision,
          comment: u.comment.trim(),
        }));

      setSubmitting(true);
      try {
        await submitShortlistDecisionsRemote(viewModel.token, valid);
        const nowIso = new Date().toISOString();
        const updateMap = new Map(valid.map((v) => [v.applicationId, v]));
        setPublicShortlist((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            items: prev.items.map((item) => {
              const next = updateMap.get(item.applicationId);
              if (!next) return item;
              return {
                ...item,
                decision: next.decision,
                comment: next.comment,
                decidedAt: nowIso,
              };
            }),
          };
        });
      } catch (err) {
        pushToast({
          title: "Could not submit feedback",
          description:
            err instanceof Error
              ? err.message
              : "Please try again or contact your recruiter.",
          variant: "error",
        });
        return;
      } finally {
        setSubmitting(false);
      }
    } else {
      submitShortlistDecisions(viewModel.token, updates);
    }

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
        {canSeeRecruiterLinks ? (
          <Link
            href={viewModel.jobId ? `/jobs/${viewModel.jobId}` : "/dashboard"}
            onClick={() => setRole("recruiter")}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-brand-navy"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to recruiter board
          </Link>
        ) : (
          <span className="text-xs font-medium text-slate-500">
            Right Advisors • Client Review Portal
          </span>
        )}

        {viewModel.source === "store" && db.shortlists.length > 1 ? (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">Shortlist:</span>
            <select
              value={viewModel.token}
              onChange={(e) => setActiveShortlistToken(e.target.value)}
              aria-label="Switch shortlist"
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
              Expires {formatShortDate(viewModel.expiresAt)}
            </span>
          </div>

          <h1 className="mt-3 text-xl font-bold tracking-tight sm:text-2xl">
            {viewModel.jobTitle}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1 font-medium text-white">
              <Building2 className="h-3.5 w-3.5" />
              {viewModel.clientName} ({viewModel.clientContactName})
            </span>
            {viewModel.jobLocation ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {viewModel.jobLocation}
              </span>
            ) : null}
            <span>{viewModel.items.length} shortlisted candidates</span>
          </div>
        </div>

        <CardContent className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 px-6 py-3 text-xs text-slate-600">
          <span>
            <strong>Privacy filter active:</strong> Showing permitted fields only
            (phone numbers, personal email, and internal recruiter notes are hidden).
          </span>
          <span className="font-mono text-[11px] text-slate-500">
            /s/{viewModel.token}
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
                Feedback saved for {viewModel.items.length} candidate(s)
              </p>
              <p className="mt-0.5 text-xs text-emerald-800">
                {acceptedCount} accepted (moved to{" "}
                <strong>Client shortlisted</strong>) • {rejectedCount} rejected
                (moved to <strong>Rejected</strong>). Your recruiter has been notified.
              </p>
            </div>
          </div>
          {canSeeRecruiterLinks && viewModel.jobId ? (
            <Link
              href={`/jobs/${viewModel.jobId}`}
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
        {viewModel.items.map((item) => {
          const { candidate } = item;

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
                  {candidate.summary}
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
                      {candidate.languages.join(", ") || "—"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <BadgeCheck className="h-3.5 w-3.5 text-brand-teal" />
                    <span className="truncate">
                      {candidate.certifications.join(", ") ||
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
            {submittedCount} of {viewModel.items.length} submitted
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
          {submittedCount > 0 && canSeeRecruiterLinks && viewModel.jobId ? (
            <Link
              href={`/jobs/${viewModel.jobId}`}
              onClick={() => setRole("recruiter")}
              className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              See on board →
            </Link>
          ) : null}
          <Button
            variant={hasUnsavedChanges ? "accent" : "outline"}
            onClick={() => void handleSubmit()}
            disabled={submitting || (!hasUnsavedChanges && submittedCount > 0)}
            className="w-full sm:w-auto"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {submitting
              ? "Submitting..."
              : hasUnsavedChanges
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
