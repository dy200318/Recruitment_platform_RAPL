"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  Languages,
  LayoutGrid,
  List,
  MapPin,
  Pencil,
  Phone,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  XCircle,
  Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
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
  formatExpiryCountdown,
  formatHiringCode,
  formatShortDate,
  getInitials,
} from "@/lib/utils";

interface ShortlistViewProps {
  routeToken: string;
}

interface ShortlistRenderItem {
  applicationId: string;
  decision: ShortlistDecision;
  comment: string;
  decidedAt: string | null;
  candidate: {
    fullName: string;
    currentRole: string;
    expMonths: number;
    city: string;
    noticeDays: number;
    skills: string[];
    languages: string[];
    certifications: string[];
    summary: string;
    educationLabel: string;
    resumeFileName: string;
    // Strictly populated ONLY for authenticated store/recruiter views (never on public RPC links)
    expectedCtc?: string;
    phone?: string;
  };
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
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [mountedNowMs, setMountedNowMs] = useState<number | null>(null);

  useEffect(() => {
    setMountedNowMs(Date.now());
  }, []);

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
    isLiveSupabase &&
    !storeShortlist &&
    Boolean(routeToken) &&
    liveStatus !== "loading";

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
          err instanceof Error ? err.message : "Could not load shortlist link.",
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
      const items: ShortlistRenderItem[] = storeShortlist.items
        .map((item): ShortlistRenderItem | null => {
          const app = db.applications.find((a) => a.id === item.applicationId);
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
              educationLabel:
                candidate.parsedResume.education[0]?.degree ??
                formatExperience(candidate.expMonths),
              resumeFileName: candidate.parsedResume.fileName,
              // Privileged fields only for authenticated recruiter/store view
              expectedCtc: candidate.expectedCtc || undefined,
              phone: candidate.phone || undefined,
            },
          };
        })
        .filter((x): x is ShortlistRenderItem => x !== null);

      return {
        source: "store" as const,
        token: storeShortlist.token,
        expiresAt: storeShortlist.expiresAt,
        jobId: job?.id ?? null,
        jobTitle: job?.title ?? "Candidate Shortlist",
        jobLocation: job?.location ?? "",
        clientName: client?.name ?? "Client",
        clientContactName: client?.contactName ?? "Reviewer",
        items,
      };
    }

    if (publicShortlist) {
      const items: ShortlistRenderItem[] = publicShortlist.items.map((item) => ({
        applicationId: item.applicationId,
        decision: item.decision,
        comment: item.comment,
        decidedAt: item.decidedAt,
        candidate: {
          fullName: item.candidate.fullName,
          currentRole: item.candidate.currentRole,
          expMonths: item.candidate.expMonths,
          city: item.candidate.city,
          noticeDays: item.candidate.noticeDays,
          skills: item.candidate.skills,
          languages: item.candidate.languages,
          certifications: item.candidate.certifications,
          summary: item.candidate.summary,
          educationLabel: formatExperience(item.candidate.expMonths),
          resumeFileName: "Resume attached",
        },
      }));

      return {
        source: "public" as const,
        token: publicShortlist.token,
        expiresAt: publicShortlist.expiresAt,
        jobId: null,
        jobTitle: publicShortlist.job.title,
        jobLocation: publicShortlist.job.location,
        clientName: publicShortlist.client.name,
        clientContactName: publicShortlist.client.contactName,
        items,
      };
    }

    return null;
  }, [
    storeShortlist,
    publicShortlist,
    db.jobs,
    db.clients,
    db.applications,
    db.candidates,
  ]);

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

  if (
    isLiveSupabase &&
    (publicLoading || (liveStatus === "loading" && !viewModel))
  ) {
    return (
      <Card className="mx-auto max-w-2xl">
        <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-brand-navy" />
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
  // Per approved privacy decision: phone & expected pay ONLY shown to signed-in recruiter/store views
  const showPrivateCommercials =
    viewModel.source === "store" && (!isLiveSupabase || liveStatus === "connected");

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

  const pendingDraftCount = viewModel.items.filter(
    (item) => (drafts[item.applicationId]?.decision ?? item.decision) === "pending",
  ).length;

  const hasUnsavedChanges = unsavedItemsCount > 0;
  const hiringCode = formatHiringCode(viewModel.token);
  const expiryLabel =
    mountedNowMs === null
      ? `Expires ${formatShortDate(viewModel.expiresAt)}`
      : formatExpiryCountdown(viewModel.expiresAt, mountedNowMs);

  // 4-step Hiring Order tracker state
  const allDecided =
    viewModel.items.length > 0 && submittedCount === viewModel.items.length;
  const trackerSteps = [
    { label: "Job posted", state: "done" as const },
    {
      label: "Candidates matched",
      state: viewModel.items.length > 0 ? ("done" as const) : ("upcoming" as const),
    },
    {
      label: "Ready to call",
      state: allDecided ? ("done" as const) : ("active" as const),
    },
    {
      label: "Hired",
      state:
        allDecided && acceptedCount > 0
          ? ("done" as const)
          : acceptedCount > 0
            ? ("active" as const)
            : ("upcoming" as const),
    },
  ];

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

  const handleConfirmAllPending = () => {
    setSubmittedBanner(false);
    setDrafts((prev) => {
      const next = { ...prev };
      for (const item of viewModel.items) {
        const cur = next[item.applicationId] ?? {
          decision: item.decision,
          comment: item.comment,
        };
        if (cur.decision === "pending") {
          next[item.applicationId] = { ...cur, decision: "accepted" };
        }
      }
      return next;
    });
    pushToast({
      title: "Marked all pending as Accept",
      description: "Click Submit decisions below to send your confirmations.",
      variant: "default",
    });
  };

  const handleSubmit = async () => {
    if (decidedCount === 0) {
      pushToast({
        title: "No decisions selected yet",
        description:
          "Mark at least one candidate as Accept or Reject before submitting.",
        variant: "warning",
      });
      return;
    }

    if (!hasUnsavedChanges) {
      pushToast({
        title: "Already submitted",
        description:
          "All selected decisions are already saved and synced to the recruiter board.",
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
    <div className="mx-auto max-w-4xl space-y-5 pb-6">
      {/* Top context bar */}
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
            <Select
              value={viewModel.token}
              onChange={(e) => setActiveShortlistToken(e.target.value)}
              aria-label="Switch shortlist"
              className="h-7 rounded-md border border-border bg-white px-2 font-mono text-xs text-slate-700"
            >
              {db.shortlists.map((s) => (
                <option key={s.id} value={s.token}>
                  {s.token} ({s.items.length})
                </option>
              ))}
            </Select>
          </div>
        ) : null}
      </div>

      {/* Royal-Blue Hiring Order Hero + 4-Step Tracker Card */}
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-brand-navy via-brand-royal to-brand-sky p-5 text-white shadow-md sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white backdrop-blur">
            <MapPin className="h-3.5 w-3.5 text-emerald-300" />
            {viewModel.jobLocation || "Remote"}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-medium text-white">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
            No login required • {expiryLabel}
          </span>
        </div>

        <h1 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-3xl">
          Your hiring order is on the way!
        </h1>
        <p className="mt-1 text-sm text-blue-100">
          Hi <strong className="text-white">{viewModel.clientName}</strong>,{" "}
          {viewModel.items.length} candidate
          {viewModel.items.length === 1 ? "" : "s"} for{" "}
          <strong className="text-white">{viewModel.jobTitle}</strong> are ready
          for review.
        </p>

        {/* White rounded 4-step Hiring Order tracker */}
        <div className="mt-5 rounded-xl bg-white p-4 text-slate-900 shadow-lg sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
                HIRING #{hiringCode}
              </p>
              <p className="mt-0.5 text-lg font-extrabold text-slate-900 sm:text-xl">
                {allDecided ? "Feedback Complete" : "Out for Hiring"}
              </p>
              <p className="text-xs text-slate-600">
                Hiring in:{" "}
                <strong className="text-brand-navy">1 click</strong>
              </p>
            </div>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-brand-navy">
              <Briefcase className="h-5 w-5" />
            </div>
          </div>

          {/* 4-step tracker: fixed-height top row on a 4-col grid so circles & lines stay razor-straight on every screen size */}
          <div className="mt-5 grid grid-cols-4 items-start">
            {trackerSteps.map((step, idx) => (
              <div
                key={step.label}
                className="flex min-w-0 flex-col items-center gap-1.5"
              >
                <div className="flex h-7 w-full items-center">
                  <div
                    className={cn(
                      "h-1 flex-1",
                      idx === 0
                        ? "bg-transparent"
                        : step.state === "done" || step.state === "active"
                          ? "bg-emerald-600"
                          : "bg-slate-200",
                    )}
                  />
                  <span
                    className={cn(
                      "relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2",
                      step.state === "done"
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : step.state === "active"
                          ? "border-brand-navy bg-white text-brand-navy ring-4 ring-blue-100"
                          : "border-slate-200 bg-slate-100 text-slate-400",
                    )}
                  >
                    {step.state === "done" ? (
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    ) : null}
                  </span>
                  <div
                    className={cn(
                      "h-1 flex-1",
                      idx === trackerSteps.length - 1
                        ? "bg-transparent"
                        : step.state === "done"
                          ? "bg-emerald-600"
                          : "bg-slate-200",
                    )}
                  />
                </div>
                <span
                  className={cn(
                    "px-0.5 text-center text-[10px] font-bold leading-tight sm:text-[11px]",
                    step.state === "done"
                      ? "text-emerald-700"
                      : step.state === "active"
                        ? "text-brand-navy"
                        : "text-slate-400",
                  )}
                >
                  {step.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Privacy note + View toggle + Bulk button */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-blue-100">
            {showPrivateCommercials
              ? "Signed-in view: Expected pay & direct CALL enabled."
              : "Privacy filter active: phone, email, expected pay & internal notes are hidden."}
          </p>
          <div className="inline-flex rounded-lg bg-white/15 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-colors",
                viewMode === "cards"
                  ? "bg-white text-brand-navy shadow-sm"
                  : "text-white hover:bg-white/10",
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-colors",
                viewMode === "table"
                  ? "bg-white text-brand-navy shadow-sm"
                  : "text-white hover:bg-white/10",
              )}
            >
              <List className="h-3.5 w-3.5" />
              Table
            </button>
          </div>
        </div>
      </section>

      {/* Urgency bar & Bulk action */}
      {!allDecided ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs">
          <span className="font-bold uppercase tracking-wide text-rose-800">
            Action required: candidate shortlist {expiryLabel.toLowerCase()}
          </span>
          {pendingDraftCount > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="default"
              onClick={handleConfirmAllPending}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Confirm all pending ({pendingDraftCount}) →
            </Button>
          ) : null}
        </div>
      ) : null}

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
                (moved to <strong>Rejected</strong>). Your recruiter has been
                notified.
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

      {/* Section title */}
      <div className="flex items-center justify-between px-1">
        <h2 className="text-base font-extrabold text-slate-900">
          Top {viewModel.items.length} shortlisted candidate
          {viewModel.items.length === 1 ? "" : "s"}
        </h2>
        <span className="font-mono text-[11px] text-slate-500">
          /s/{viewModel.token}
        </span>
      </div>

      {/* TABLE VIEW (Image 3: Interview Confirmation Portal layout) */}
      {viewMode === "table" ? (
        <div className="overflow-x-auto rounded-xl border border-border bg-white shadow-sm">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="bg-brand-sky text-xs font-bold uppercase tracking-wider text-white">
                <th className="px-4 py-3">Candidate Name</th>
                <th className="px-4 py-3">Recruitment ID</th>
                {showPrivateCommercials ? (
                  <th className="px-4 py-3">Expected Pay</th>
                ) : (
                  <th className="px-4 py-3">Experience / Notice</th>
                )}
                <th className="px-4 py-3 text-right">Status / Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {viewModel.items.map((item) => {
                const { candidate } = item;
                const draft = drafts[item.applicationId] ?? {
                  decision: item.decision,
                  comment: item.comment,
                };
                const shortRecId = `#${item.applicationId.slice(-4).toUpperCase()}`;

                return (
                  <tr
                    key={item.applicationId}
                    className="transition-colors hover:bg-slate-50/80"
                  >
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">
                        {candidate.fullName}
                      </p>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-sky">
                        {candidate.currentRole}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs italic text-slate-600">
                      Recruitment ID: {shortRecId}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-800">
                      {showPrivateCommercials
                        ? (candidate.expectedCtc ?? "—")
                        : `${formatExperience(candidate.expMonths)} • ${candidate.noticeDays}d`}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setDecision(item.applicationId, "accepted")
                          }
                          className={cn(
                            "rounded-md border px-3 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors",
                            draft.decision === "accepted"
                              ? "border-brand-sky bg-brand-sky text-white"
                              : "border-slate-300 bg-white text-slate-700 hover:border-brand-sky hover:text-brand-sky",
                          )}
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDecision(item.applicationId, "rejected")
                          }
                          className={cn(
                            "rounded-md border px-3 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors",
                            draft.decision === "rejected"
                              ? "border-rose-600 bg-rose-600 text-white"
                              : "border-slate-300 bg-slate-100 text-slate-700 hover:border-rose-400 hover:text-rose-700",
                          )}
                        >
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* CARDS VIEW (Image 2: high-scan royal-blue/white candidate cards) */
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
              <div
                key={item.applicationId}
                className={cn(
                  "overflow-hidden rounded-2xl border bg-white shadow-sm transition-all",
                  isLocked && item.decision === "accepted"
                    ? "border-emerald-300"
                    : isLocked && item.decision === "rejected"
                      ? "border-rose-300"
                      : !isLocked && draft.decision === "accepted"
                        ? "border-emerald-400 ring-2 ring-emerald-100"
                        : !isLocked && draft.decision === "rejected"
                          ? "border-rose-400 ring-2 ring-rose-100"
                          : "border-border",
                )}
              >
                {/* Thin status strip */}
                <div
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2 text-xs font-medium",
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
                          — click <strong>Submit decisions</strong> below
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

                {/* High-scan card body */}
                <div className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div>
                        <h3 className="text-lg font-extrabold uppercase tracking-tight text-slate-900">
                          {candidate.fullName}
                        </h3>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          {candidate.currentRole}
                        </p>
                      </div>

                      {showPrivateCommercials && candidate.expectedCtc ? (
                        <span className="inline-flex items-center rounded-full bg-blue-100 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-brand-navy">
                          Expects {candidate.expectedCtc}
                        </span>
                      ) : null}

                      <div className="space-y-1 pt-0.5 text-xs text-slate-700">
                        <p className="flex items-center gap-1.5">
                          <GraduationCap className="h-3.5 w-3.5 shrink-0 text-brand-navy" />
                          <span>
                            {candidate.educationLabel} •{" "}
                            {formatExperience(candidate.expMonths)} exp
                          </span>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                          <span>
                            {candidate.city} • Notice {candidate.noticeDays} days
                          </span>
                        </p>
                      </div>

                      <div className="inline-flex max-w-full items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
                        <span className="shrink-0 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                          PDF
                        </span>
                        <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="min-w-0 truncate font-medium text-slate-800">
                          {candidate.resumeFileName}
                        </span>
                      </div>
                    </div>

                    {/* Right circular avatar + recruiter-only CALL button */}
                    <div className="flex shrink-0 flex-col items-center gap-2.5">
                      <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-brand-navy bg-blue-50 text-xl font-extrabold text-brand-navy">
                        {getInitials(candidate.fullName)}
                      </div>
                      {showPrivateCommercials && candidate.phone ? (
                        <a
                          href={`tel:${candidate.phone.replace(/[^\d+]/g, "")}`}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-brand-navy bg-white px-3.5 text-xs font-bold uppercase text-brand-navy transition-colors hover:bg-brand-navy hover:text-white"
                        >
                          <Phone className="h-3.5 w-3.5 text-rose-500" />
                          Call
                        </a>
                      ) : null}
                    </div>
                  </div>

                  {/* Summary & skills */}
                  <p className="mt-4 text-sm leading-relaxed text-slate-700">
                    {candidate.summary}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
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

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Languages className="h-3.5 w-3.5 text-slate-400" />
                      {candidate.languages.join(", ") || "—"}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" />
                      {candidate.certifications.join(", ") || "Degree verified"}
                    </span>
                  </div>

                  {/* Actions & comment */}
                  <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-end sm:justify-between">
                    <div className="flex-1">
                      <label
                        htmlFor={`comment-${item.applicationId}`}
                        className="mb-1 block text-xs font-medium text-slate-600"
                      >
                        Feedback comment {isLocked ? "" : "(optional)"}
                      </label>
                      {isLocked ? (
                        <p className="rounded-md border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          {item.comment.trim() || "No comment added."}
                        </p>
                      ) : (
                        <input
                          id={`comment-${item.applicationId}`}
                          type="text"
                          value={draft.comment}
                          onChange={(e) =>
                            setComment(item.applicationId, e.target.value)
                          }
                          placeholder="e.g. Schedule interview Tuesday afternoon"
                          className="h-9 w-full rounded-md border border-input bg-white px-3 text-xs shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      )}
                    </div>

                    {isLocked ? (
                      <Badge
                        variant={
                          item.decision === "accepted"
                            ? "success"
                            : "destructive"
                        }
                        className="shrink-0 px-3 py-1.5 text-xs font-semibold"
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
                          onClick={() =>
                            setDecision(item.applicationId, "accepted")
                          }
                          className={cn(
                            "inline-flex h-9 items-center gap-1.5 rounded-md border px-3.5 text-xs font-bold transition-all",
                            draft.decision === "accepted"
                              ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                              : "border-border bg-white text-slate-700 hover:border-emerald-500 hover:text-emerald-700",
                          )}
                          aria-pressed={draft.decision === "accepted"}
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDecision(item.applicationId, "rejected")
                          }
                          className={cn(
                            "inline-flex h-9 items-center gap-1.5 rounded-md border px-3.5 text-xs font-bold transition-all",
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
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Sticky submit footer (pinned on tablet/desktop only so mobile viewport stays unobstructed) */}
      <div className="z-10 flex flex-col gap-3 rounded-xl border border-border bg-white/95 p-4 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between md:sticky md:bottom-4">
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
