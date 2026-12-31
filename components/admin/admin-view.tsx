"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Download,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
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
import { Select } from "@/components/ui/select";
import {
  createDeletionRequestLive,
  enqueueOutboxEventLive,
  fetchAuditLogsLive,
  fetchDeletionRequestsLive,
  fetchOutboxEventsLive,
  insertAuditLogLive,
  retryOutboxEventLive,
  updateDeletionRequestStatusLive,
  type DbAuditLog,
  type DbDeletionRequest,
  type DbOutboxEvent,
} from "@/lib/data/supabase/live-db";
import {
  canRetryOutboxEvent,
  summarizeOutboxStatuses,
} from "@/lib/rules/outbox";
import { buildCandidateDataExport } from "@/lib/rules/privacy";
import { LIVE_TOKEN_KEY, useDemoStore } from "@/lib/store/demo-store";
import { formatDateTime } from "@/lib/utils";

export function AdminView() {
  const {
    db,
    isLiveSupabase,
    liveStatus,
    liveAgencyId,
    liveRecruiterName,
    pushToast,
  } = useDemoStore();

  const [selectedCandidateId, setSelectedCandidateId] = useState(
    db.candidates[0]?.id ?? "",
  );
  const [deletionReason, setDeletionReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [auditLogs, setAuditLogs] = useState<DbAuditLog[]>([]);
  const [deletionRequests, setDeletionRequests] = useState<DbDeletionRequest[]>(
    [],
  );
  const [outboxEvents, setOutboxEvents] = useState<DbOutboxEvent[]>([]);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [governanceWarning, setGovernanceWarning] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (!selectedCandidateId && db.candidates[0]?.id) {
      setSelectedCandidateId(db.candidates[0].id);
    }
  }, [db.candidates, selectedCandidateId]);

  const loadGovernance = useCallback(async () => {
    if (!isLiveSupabase || liveStatus !== "connected") return;
    const token =
      typeof window !== "undefined"
        ? window.localStorage.getItem(LIVE_TOKEN_KEY)
        : null;
    if (!token) return;

    setLoadingRecords(true);
    setGovernanceWarning(null);
    try {
      const [auditRes, deletionRes, outboxRes] = await Promise.allSettled([
        fetchAuditLogsLive(token),
        fetchDeletionRequestsLive(token),
        fetchOutboxEventsLive(token),
      ]);
      const failedSections: string[] = [];
      if (auditRes.status === "fulfilled") {
        setAuditLogs(auditRes.value);
      } else {
        failedSections.push("audit logs");
      }
      if (deletionRes.status === "fulfilled") {
        setDeletionRequests(deletionRes.value);
      } else {
        failedSections.push("deletion requests");
      }
      if (outboxRes.status === "fulfilled") {
        setOutboxEvents(outboxRes.value);
      } else {
        failedSections.push("outbox queue");
      }
      if (failedSections.length > 0) {
        setGovernanceWarning(
          `Could not load: ${failedSections.join(", ")}. Confirm you are signed in as a recruiter and migrations 0004+ are applied.`,
        );
      }
    } finally {
      setLoadingRecords(false);
    }
  }, [isLiveSupabase, liveStatus]);

  useEffect(() => {
    void loadGovernance();
  }, [loadGovernance]);

  const getToken = () =>
    typeof window !== "undefined"
      ? window.localStorage.getItem(LIVE_TOKEN_KEY)
      : null;

  const handleExportCandidate = async () => {
    const candidate = db.candidates.find((c) => c.id === selectedCandidateId);
    if (!candidate) return;

    const payload = buildCandidateDataExport(candidate, db.applications);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `candidate-export-${candidate.id.slice(0, 12)}.json`;
    a.click();
    URL.revokeObjectURL(url);

    if (isLiveSupabase && liveAgencyId) {
      const token = getToken();
      if (token) {
        try {
          await insertAuditLogLive(token, {
            agencyId: liveAgencyId,
            actorName: liveRecruiterName ?? "Recruiter",
            action: "privacy.export_candidate_data",
            resourceType: "candidate",
            resourceId: candidate.id,
            metadata: { applicationCount: payload.applications.length },
          });
          void loadGovernance();
        } catch {
          // Do not block the user's download if audit logging fails.
        }
      }
    }

    pushToast({
      title: "Data export downloaded",
      description: `Safe JSON export generated for ${candidate.fullName} (private recruiter notes excluded).`,
      variant: "success",
    });
  };

  const handleCreateDeletionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = db.candidates.find((c) => c.id === selectedCandidateId);
    if (!candidate) return;

    const reason =
      deletionReason.trim() || "Candidate requested profile erasure";

    if (!isLiveSupabase) {
      setDeletionRequests((prev) => [
        {
          id: `del-${Date.now()}`,
          candidate_id: candidate.id,
          reason,
          status: "pending",
          requested_at: new Date().toISOString(),
          resolved_at: null,
          resolved_by: null,
        },
        ...prev,
      ]);
      setAuditLogs((prev) => [
        {
          id: `aud-${Date.now()}`,
          actor_name: "Asha Nair (Demo)",
          action: "privacy.create_deletion_request",
          resource_type: "candidate",
          resource_id: candidate.id,
          metadata: { reason },
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      setOutboxEvents((prev) => [
        {
          id: `obx-${Date.now()}`,
          event_type: "privacy.deletion_requested",
          aggregate_type: "candidate",
          aggregate_id: candidate.id,
          idempotency_key: `privacy.deletion_requested:${candidate.id}:${Date.now()}`,
          payload: { hasReason: Boolean(deletionReason.trim()) },
          status: "pending",
          attempts: 0,
          max_attempts: 5,
          last_error: null,
          created_at: new Date().toISOString(),
          processed_at: null,
        },
        ...prev,
      ]);
      setDeletionReason("");
      pushToast({
        title: "Deletion request logged (demo)",
        description: `Queued for ${candidate.fullName} in browser memory.`,
        variant: "success",
      });
      return;
    }

    const token = getToken();
    if (!token || !liveAgencyId) {
      pushToast({
        title: "Sign in required",
        description: "Sign in as a recruiter to submit a live deletion request.",
        variant: "warning",
      });
      return;
    }

    setSubmitting(true);
    try {
      await createDeletionRequestLive(token, {
        agencyId: liveAgencyId,
        candidateId: candidate.id,
        reason,
      });
      await insertAuditLogLive(token, {
        agencyId: liveAgencyId,
        actorName: liveRecruiterName ?? "Recruiter",
        action: "privacy.create_deletion_request",
        resourceType: "candidate",
        resourceId: candidate.id,
        metadata: { reason },
      });
      await enqueueOutboxEventLive(token, {
        agencyId: liveAgencyId,
        eventType: "privacy.deletion_requested",
        aggregateType: "candidate",
        aggregateId: candidate.id,
        idempotencyKey: `privacy.deletion_requested:${candidate.id}:${Date.now()}`,
        payload: { hasReason: Boolean(deletionReason.trim()) },
      }).catch(() => {
        pushToast({
          title: "Outbox event not queued",
          description:
            "Deletion request recorded, but privacy.deletion_requested could not be added to outbox_events.",
          variant: "warning",
        });
      });
      setDeletionReason("");
      await loadGovernance();
      pushToast({
        title: "Deletion request recorded",
        description: "Saved to deletion_requests and append-only audit_logs.",
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Could not create request",
        description:
          err instanceof Error ? err.message : "Database write failed.",
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateDeletionStatus = async (
    reqItem: DbDeletionRequest,
    nextStatus: DbDeletionRequest["status"],
  ) => {
    const actor = liveRecruiterName ?? "Asha Nair (Demo)";
    if (!isLiveSupabase) {
      setDeletionRequests((prev) =>
        prev.map((r) =>
          r.id === reqItem.id
            ? {
                ...r,
                status: nextStatus,
                resolved_by: actor,
                resolved_at:
                  nextStatus === "completed" || nextStatus === "rejected"
                    ? new Date().toISOString()
                    : null,
              }
            : r,
        ),
      );
      return;
    }

    const token = getToken();
    if (!token || !liveAgencyId) return;

    try {
      await updateDeletionRequestStatusLive(
        token,
        reqItem.id,
        nextStatus,
        actor,
      );
      await insertAuditLogLive(token, {
        agencyId: liveAgencyId,
        actorName: actor,
        action: "privacy.update_deletion_request",
        resourceType: "deletion_request",
        resourceId: reqItem.id,
        metadata: { status: nextStatus },
      });
      await loadGovernance();
      pushToast({
        title: `Request marked ${nextStatus}`,
        description: "Recorded in audit_logs.",
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Status update failed",
        description:
          err instanceof Error ? err.message : "Database update failed.",
        variant: "error",
      });
    }
  };

  const candidateNameById = (id: string) =>
    db.candidates.find((c) => c.id === id)?.fullName ?? id.slice(0, 8);

  const openJobsCount = db.jobs.filter((j) => j.status === "open").length;

  if (isLiveSupabase && liveStatus === "loading") {
    return (
      <Card className="mx-auto max-w-2xl">
        <CardContent className="flex items-center justify-center gap-2 p-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-brand-navy" />
          Loading governance workspace...
        </CardContent>
      </Card>
    );
  }

  if (isLiveSupabase && liveStatus === "unauthenticated") {
    return (
      <Card className="mx-auto max-w-2xl">
        <CardContent className="space-y-3 p-10 text-center">
          <ShieldAlert className="mx-auto h-9 w-9 text-amber-600" />
          <h1 className="text-xl font-bold text-slate-900">
            Recruiter authentication required
          </h1>
          <p className="text-sm text-muted-foreground">
            Admin governance, privacy exports, and audit logs are protected by Row-Level Security.
          </p>
          <Link
            href="/login"
            className="inline-flex h-9 items-center rounded-md bg-brand-navy px-4 text-xs font-medium text-white"
          >
            Sign in →
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-teal">
            Administration &amp; Privacy Ops
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Governance, exports &amp; audit log
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage candidate data-access exports (GDPR/DPDP), deletion requests, and append-only audit trails.
          </p>
        </div>
        <Badge variant="success" className="w-fit text-xs">
          <ShieldCheck className="mr-1 h-3.5 w-3.5" />
          RLS isolated
        </Badge>
      </div>

      {/* Quick counts */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Organisations / Clients</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {db.clients.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Open Mandates</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {openJobsCount}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {db.jobs.length} total
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Deletion Requests</p>
            <p className="mt-1 text-2xl font-bold text-amber-700">
              {
                deletionRequests.filter(
                  (r) => r.status === "pending" || r.status === "in_review",
                ).length
              }
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Audit Events Loaded</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {auditLogs.length}
            </p>
          </CardContent>
        </Card>
      </div>

      {governanceWarning ? (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900"
        >
          {governanceWarning}
        </div>
      ) : null}

      {/* Privacy Export & Deletion Queue */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="border-b border-border pb-4">
            <CardTitle>Data export &amp; erasure request</CardTitle>
            <CardDescription>
              Export candidate data without internal recruiter notes, or queue a formal deletion request.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 p-5">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-candidate-select"
                className="text-xs font-medium text-slate-700"
              >
                Select candidate
              </label>
              <Select
                fullWidth
                id="admin-candidate-select"
                value={selectedCandidateId}
                onChange={(e) => setSelectedCandidateId(e.target.value)}
                className="h-9 rounded-md border border-input bg-white px-3 text-sm text-slate-800"
              >
                {db.candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({c.city || "No city"})
                  </option>
                ))}
              </Select>
            </div>

            <Button
              type="button"
              variant="outline"
              disabled={!selectedCandidateId}
              onClick={() => void handleExportCandidate()}
              className="w-full"
            >
              <Download className="h-4 w-4" />
              Export candidate JSON (GDPR / DPDP)
            </Button>

            <form
              onSubmit={(e) => void handleCreateDeletionRequest(e)}
              className="space-y-3 border-t border-slate-100 pt-4"
            >
              <Input
                value={deletionReason}
                onChange={(e) => setDeletionReason(e.target.value)}
                placeholder="Reason for deletion request (optional)"
                aria-label="Deletion request reason"
              />
              <Button
                type="submit"
                variant="destructive"
                disabled={submitting || !selectedCandidateId}
                className="w-full"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                Queue deletion request
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b border-border pb-4">
            <CardTitle>Deletion request queue</CardTitle>
            <CardDescription>
              Track review and fulfillment across DB, storage, and downstream backups.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 p-5">
            {loadingRecords ? (
              <p className="text-xs text-muted-foreground">Loading requests...</p>
            ) : deletionRequests.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 p-4 text-xs text-muted-foreground">
                No deletion requests queued.
              </p>
            ) : (
              deletionRequests.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-border bg-slate-50/70 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {candidateNameById(item.candidate_id)}
                    </span>
                    <Select
                      value={item.status}
                      onChange={(e) =>
                        void handleUpdateDeletionStatus(
                          item,
                          e.target.value as DbDeletionRequest["status"],
                        )
                      }
                      aria-label="Update deletion request status"
                      className="h-7 rounded border border-input bg-white px-2 text-[11px] font-medium text-slate-800"
                    >
                      <option value="pending">pending</option>
                      <option value="in_review">in_review</option>
                      <option value="completed">completed</option>
                      <option value="rejected">rejected</option>
                    </Select>
                  </div>
                  <p className="mt-1 text-slate-600">
                    {item.reason || "No reason supplied."}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-500">
                    Requested {formatDateTime(item.requested_at)}
                    {item.resolved_by ? ` • Updated by ${item.resolved_by}` : ""}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recruiter Team & Roles */}
      <Card>
        <CardHeader className="border-b border-border pb-4">
          <CardTitle>Team members &amp; roles ({db.recruiters.length})</CardTitle>
          <CardDescription>
            Tenant-scoped recruiter membership and assigned mandate counts.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
          {db.recruiters.map((rec) => {
            const jobCount = db.jobs.filter(
              (j) => j.assignedRecruiterId === rec.id,
            ).length;
            return (
              <div
                key={rec.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-slate-50/70 p-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-navy text-xs font-bold text-white">
                    {rec.initials}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {rec.fullName}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {rec.email}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <Badge variant="accent" className="capitalize">
                    {rec.role}
                  </Badge>
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    {jobCount} mandate{jobCount === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Transactional outbox queue */}
      <Card>
        <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Transactional outbox queue ({outboxEvents.length})</CardTitle>
            <CardDescription>
              Async delivery events (interviews, shortlists, resume uploads, privacy requests) backed by{" "}
              <code className="font-mono text-[11px]">outbox_events</code>.
            </CardDescription>
          </div>
          {(() => {
            const counts = summarizeOutboxStatuses(outboxEvents);
            return (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <Badge variant="warning">Pending: {counts.pending}</Badge>
                <Badge variant="accent">Processing: {counts.processing}</Badge>
                <Badge variant="success">Completed: {counts.completed}</Badge>
                <Badge
                  variant={counts.dead_letter > 0 ? "destructive" : "secondary"}
                >
                  Dead letter: {counts.dead_letter}
                </Badge>
              </div>
            );
          })()}
        </CardHeader>
        <CardContent className="divide-y divide-border p-0">
          {outboxEvents.length === 0 ? (
            <p className="p-6 text-xs text-muted-foreground">
              No outbox events queued yet. Schedule an interview, share a shortlist, upload a resume, or queue a deletion request to populate this queue.
            </p>
          ) : (
            outboxEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        ev.status === "completed"
                          ? "success"
                          : ev.status === "dead_letter"
                            ? "destructive"
                            : ev.status === "processing"
                              ? "accent"
                              : "warning"
                      }
                      className="text-[10px]"
                    >
                      {ev.status}
                    </Badge>
                    <span className="font-mono font-semibold text-brand-navy">
                      {ev.event_type}
                    </span>
                    <span className="text-slate-500">
                      {ev.aggregate_type} ({ev.aggregate_id.slice(0, 12)})
                    </span>
                  </div>
                  {ev.last_error ? (
                    <p className="truncate text-[11px] text-rose-600">
                      Last error: {ev.last_error}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-2.5 text-[11px] text-muted-foreground">
                  <span className="font-tabular">
                    {ev.attempts}/{ev.max_attempts} attempts
                  </span>
                  <span>{formatDateTime(ev.created_at)}</span>
                  {canRetryOutboxEvent(ev.status) ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={retryingId === ev.id}
                      onClick={() => {
                        void (async () => {
                          setRetryingId(ev.id);
                          try {
                            if (!isLiveSupabase) {
                              setOutboxEvents((prev) =>
                                prev.map((row) =>
                                  row.id === ev.id
                                    ? {
                                        ...row,
                                        status: "pending",
                                        attempts: 0,
                                        last_error: null,
                                      }
                                    : row,
                                ),
                              );
                            } else {
                              const token = getToken();
                              if (!token) return;
                              await retryOutboxEventLive(token, ev.id);
                              await loadGovernance();
                            }
                            pushToast({
                              title: "Outbox event re-queued",
                              description: `${ev.event_type} reset to pending.`,
                              variant: "success",
                            });
                          } catch (err) {
                            pushToast({
                              title: "Retry failed",
                              description:
                                err instanceof Error
                                  ? err.message
                                  : "Could not retry outbox event.",
                              variant: "error",
                            });
                          } finally {
                            setRetryingId(null);
                          }
                        })();
                      }}
                    >
                      <RefreshCw className="h-3 w-3" />
                      Retry
                    </Button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Audit log */}
      <Card>
        <CardHeader className="border-b border-border pb-4">
          <CardTitle>Append-only audit log</CardTitle>
          <CardDescription>
            Records sensitive privacy exports, deletion actions, and administrative operations.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border p-0">
          {auditLogs.length === 0 ? (
            <p className="p-6 text-xs text-muted-foreground">
              No audit events recorded yet. Export a candidate or queue a deletion request above to verify append-only logging.
            </p>
          ) : (
            auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-brand-navy">
                    {log.action}
                  </span>{" "}
                  <span className="text-slate-600">
                    on {log.resource_type} ({log.resource_id.slice(0, 12)})
                  </span>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {log.actor_name} • {formatDateTime(log.created_at)}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
