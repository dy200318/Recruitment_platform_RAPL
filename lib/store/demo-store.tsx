"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { DATA_SOURCE } from "@/lib/data";
import {
  applyAddNote,
  applyConfirmCandidateResume,
  applyCreateShortlist,
  applyMoveStage,
  applySubmitShortlistDecisions,
  applyUpdateCandidateProfile,
  computeDashboardSummary,
  computePipelineData,
  initMockDatabase,
  type MockDatabase,
  type ShortlistDecisionUpdate,
} from "@/lib/data/mock";
import {
  moveApplicationStageRemote,
  recordConsentRemote,
  submitShortlistDecisionsRemote,
} from "@/lib/data/supabase";
import {
  clearLiveSession,
  ensureFreshAccessToken,
  getNextRefreshDelayMs,
  getStoredRoleHint,
  isExpiredAuthError,
  LIVE_TOKEN_KEY,
  parseSupabaseAuthHash,
  setStoredRoleHint,
  storeLiveSession,
} from "@/lib/data/supabase/auth";
import {
  addNoteLive,
  applyToJobLive,
  applyToOpenJobRpcLive,
  cancelActiveInterviewsLive,
  clearNotificationsLive,
  confirmResumeLive,
  createCandidateLive,
  createInterviewRecordLive,
  createJobLive,
  createShortlistLive,
  enqueueOutboxEventLive,
  ensureCandidateProfileLive,
  fetchLiveDatabase,
  insertNotificationLive,
  insertParsedResumeLive,
  markAllNotificationsReadLive,
  markNotificationReadLive,
  scheduleInterviewLive,
  updateCandidateProfileLive,
  uploadResumeFileLive,
  type LiveIdMaps,
  type MyApplicationItem,
} from "@/lib/data/supabase/live-db";
import {
  buildSafeResumeStoragePath,
  validateConsentRecord,
  validateResumeUpload,
} from "@/lib/rules/privacy";
import type {
  Candidate,
  DashboardSummary,
  DemoRole,
  InterviewMode,
  PipelineData,
  RecruiterNotification,
  Shortlist,
  Stage,
} from "@/lib/types";

export { LIVE_TOKEN_KEY };

export type LiveModeStatus =
  | "mock"
  | "unauthenticated"
  | "loading"
  | "connected"
  | "error";

interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: "default" | "success" | "error" | "warning";
}

interface PortalSession {
  signedIn: boolean;
  candidateId: string;
  authMethod: "google" | "email" | null;
  consentAccepted: boolean;
  consentVersion: string;
  consentGivenAt: string | null;
}

export interface CreateCandidateInput {
  jobId: string;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  currentTitle: string;
  expMonths: number;
  noticeDays: number;
  expectedCtc: string;
  skills: string[];
}

export interface CreateJobInput {
  title: string;
  clientId?: string;
  newClient?: {
    name: string;
    country: string;
    sector: string;
    contactName: string;
    contactEmail: string;
  };
  category: string;
  location: string;
  openings: number;
  compensation: string;
  summary: string;
}

interface DemoStoreValue {
  db: MockDatabase;
  isLiveSupabase: boolean;
  liveStatus: LiveModeStatus;
  liveUserEmail: string | null;
  liveAgencyId: string | null;
  liveRecruiterName: string | null;
  liveIsRecruiter: boolean;
  liveError: string | null;
  myApplications: MyApplicationItem[];
  refreshLiveData: (options?: { silent?: boolean }) => Promise<void>;
  ensureCandidateSelfProfile: (
    consentVersion?: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  signOutLive: () => void;
  role: DemoRole;
  setRole: (role: DemoRole) => void;
  activeRecruiterId: string;
  activeShortlistToken: string;
  setActiveShortlistToken: (token: string) => void;
  portalSession: PortalSession;
  signInPortal: (method: "google" | "email") => void;
  signOutPortal: () => void;
  dashboard: DashboardSummary;
  getPipeline: (jobId: string) => PipelineData | null;
  moveStage: (
    applicationId: string,
    toStage: Stage,
  ) => { ok: boolean; error?: string };
  createCandidate: (
    input: CreateCandidateInput,
  ) => Promise<{ ok: boolean; error?: string }>;
  createJob: (
    input: CreateJobInput,
  ) => Promise<{ ok: boolean; error?: string; slug?: string }>;
  createShortlist: (jobId: string, applicationIds: string[]) => Shortlist;
  submitShortlistDecisions: (
    token: string,
    updates: ShortlistDecisionUpdate[],
  ) => void;
  addNote: (applicationId: string, body: string) => void;
  applyToJob: (
    jobId: string,
    candidateId: string,
    jobTitleHint?: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  scheduleInterview: (
    applicationId: string,
    scheduledAtIso: string,
    summaryNote?: string,
    details?: {
      mode?: InterviewMode;
      durationMinutes?: number;
      meetingUrl?: string;
      interviewerName?: string;
    },
  ) => Promise<{ ok: boolean; error?: string }>;
  cancelInterview: (
    applicationId: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  confirmCandidateResume: (candidateId: string) => void;
  uploadCandidateResume: (
    candidateId: string,
    file: File,
    consentAccepted: boolean,
  ) => Promise<{
    ok: boolean;
    error?: string;
    fileName?: string;
    storagePath?: string;
  }>;
  updateCandidateProfile: (
    candidateId: string,
    patch: Partial<
      Pick<
        Candidate,
        "fullName" | "city" | "currentRole" | "noticeDays" | "expectedCtc" | "skills"
      >
    > & { fileName?: string },
  ) => void;
  resetDemoData: () => void;
  notifications: RecruiterNotification[];
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  clearAllNotifications: () => void;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;
}

const EMPTY_DB: MockDatabase = {
  recruiters: [],
  clients: [],
  jobs: [],
  candidates: [],
  applications: [],
  shortlists: [],
};

const DemoStoreContext = createContext<DemoStoreValue | null>(null);

export function DemoStoreProvider({ children }: { children: React.ReactNode }) {
  const isLiveSupabase = DATA_SOURCE === "supabase";

  const [db, setDb] = useState<MockDatabase>(() =>
    isLiveSupabase ? EMPTY_DB : initMockDatabase(),
  );
  const [liveStatus, setLiveStatus] = useState<LiveModeStatus>(
    isLiveSupabase ? "loading" : "mock",
  );
  const [liveMeta, setLiveMeta] = useState<LiveIdMaps | null>(null);
  const [liveUserEmail, setLiveUserEmail] = useState<string | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);

  const [role, setRoleState] = useState<DemoRole>("recruiter");
  const [activeShortlistToken, setActiveShortlistToken] =
    useState("demo-shortlist-01");
  const [portalSession, setPortalSession] = useState<PortalSession>({
    signedIn: false,
    candidateId: "cand-01",
    authMethod: null,
    consentAccepted: false,
    consentVersion: "consent-v1.0 (Dec 2026)",
    consentGivenAt: null,
  });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [notifications, setNotifications] = useState<RecruiterNotification[]>(
    [],
  );
  const [liveMyApplications, setLiveMyApplications] = useState<
    MyApplicationItem[]
  >([]);

  const activeRecruiterId =
    liveMeta?.currentRecruiterId ?? db.recruiters[0]?.id ?? "rec-1";

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastMessage, "id">) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const durationMs =
      toast.variant === "error" || toast.variant === "success" ? 7000 : 5500;
    setToasts((prev) => [...prev.slice(-1), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, durationMs);
  }, []);

  const clearLiveAuthState = useCallback(() => {
    clearLiveSession();
    setLiveStatus("unauthenticated");
    setLiveMeta(null);
    setLiveUserEmail(null);
    setDb(EMPTY_DB);
    setNotifications([]);
    setLiveMyApplications([]);
  }, []);

  const applyLoadedLiveData = useCallback(
    (loaded: Awaited<ReturnType<typeof fetchLiveDatabase>>) => {
      setDb(loaded.db);
      setNotifications(loaded.notifications);
      setLiveMyApplications(loaded.myApplications);
      setLiveMeta(loaded.meta);
      setLiveUserEmail(loaded.userEmail);
      setStoredRoleHint(loaded.meta.currentRecruiterId ? "recruiter" : "candidate");
      if (!loaded.meta.currentRecruiterId) {
        setRoleState("candidate");
      }
      if (loaded.db.shortlists[0]?.token) {
        setActiveShortlistToken(loaded.db.shortlists[0].token);
      }
      setLiveStatus("connected");
    },
    [],
  );

  const refreshLiveData = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!isLiveSupabase) return;
      const token = await ensureFreshAccessToken();
      if (!token) {
        clearLiveAuthState();
        return;
      }

      if (!options?.silent) {
        setLiveStatus("loading");
      }
      setLiveError(null);
      try {
        const loaded = await fetchLiveDatabase(token, {
          roleHint: getStoredRoleHint(),
        });
        applyLoadedLiveData(loaded);
      } catch (err) {
        if (isExpiredAuthError(err)) {
          const retryToken = await ensureFreshAccessToken({ force: true });
          if (retryToken) {
            try {
              const loaded = await fetchLiveDatabase(retryToken, {
                roleHint: getStoredRoleHint(),
              });
              applyLoadedLiveData(loaded);
              return;
            } catch (retryErr) {
              const retryMsg =
                retryErr instanceof Error
                  ? retryErr.message
                  : "Failed to load live database.";
              setLiveError(retryMsg);
              if (isExpiredAuthError(retryErr)) {
                clearLiveAuthState();
                return;
              }
              if (!options?.silent) {
                setLiveStatus("error");
              }
              return;
            }
          }
          clearLiveAuthState();
          return;
        }
        const msg =
          err instanceof Error ? err.message : "Failed to load live database.";
        setLiveError(msg);
        if (!options?.silent) {
          setLiveStatus("error");
        }
      }
    },
    [isLiveSupabase, clearLiveAuthState, applyLoadedLiveData],
  );

  useEffect(() => {
    if (!isLiveSupabase) return;

    // Accept Supabase magic-link / OAuth #access_token=... on ANY route
    // (including root `/#access_token=...` when Supabase falls back to Site URL),
    // store access + refresh tokens safely, and immediately strip from the URL.
    if (typeof window !== "undefined" && window.location.hash.includes("access_token=")) {
      const parsedHash = parseSupabaseAuthHash(window.location.hash);
      if (parsedHash.accessToken) {
        storeLiveSession({
          accessToken: parsedHash.accessToken,
          refreshToken: parsedHash.refreshToken,
          expiresAt: parsedHash.expiresAt,
        });
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search,
        );
      }
    }

    void refreshLiveData();
  }, [isLiveSupabase, refreshLiveData]);

  useEffect(() => {
    if (!isLiveSupabase || liveStatus !== "connected") return;
    let timer: number | undefined;
    let cancelled = false;

    const schedule = () => {
      if (cancelled) return;
      const delayMs = getNextRefreshDelayMs();
      if (delayMs === null) return;
      timer = window.setTimeout(() => {
        void ensureFreshAccessToken().then((token) => {
          if (cancelled) return;
          if (!token) {
            clearLiveAuthState();
            return;
          }
          schedule();
        });
      }, delayMs);
    };

    const handleVisibility = () => {
      if (document.visibilityState !== "visible") return;
      void ensureFreshAccessToken().then((token) => {
        if (cancelled) return;
        if (!token) {
          clearLiveAuthState();
        } else {
          window.clearTimeout(timer);
          schedule();
        }
      });
    };

    schedule();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [isLiveSupabase, liveStatus, clearLiveAuthState]);

  const signOutLive = useCallback(() => {
    clearLiveAuthState();
    pushToast({
      title: "Signed out",
      description: "Your Supabase session has been cleared from this browser.",
      variant: "default",
    });
  }, [clearLiveAuthState, pushToast]);

  const setRole = useCallback(
    (nextRole: DemoRole) => {
      setRoleState(nextRole);
      const label =
        nextRole === "recruiter"
          ? isLiveSupabase
            ? `Recruiter (${liveMeta?.currentRecruiterName ?? "Live"})`
            : "Recruiter (Asha Nair)"
          : nextRole === "client"
            ? "Client view"
            : "Candidate (Portal view)";
      pushToast({
        title: `Viewing as ${label}`,
        description: isLiveSupabase
          ? "Live preview switcher."
          : "Demo role switcher — no login required in Stage A.",
        variant: "default",
      });
    },
    [pushToast, isLiveSupabase, liveMeta?.currentRecruiterName],
  );

  const dashboard = useMemo(() => computeDashboardSummary(db), [db]);

  const getPipeline = useCallback(
    (jobId: string) => computePipelineData(db, jobId),
    [db],
  );

  const moveStage = useCallback(
    (applicationId: string, toStage: Stage) => {
      const app = db.applications.find((a) => a.id === applicationId);
      const actor =
        liveMeta?.currentRecruiterName ??
        db.recruiters.find((r) => r.id === activeRecruiterId)?.fullName ??
        "Recruiter";

      const result = applyMoveStage(db, applicationId, toStage, actor);
      if (result.ok) {
        setDb(result.db);

        if (toStage === "joined" && app) {
          const prevJob = db.jobs.find((j) => j.id === app.jobId);
          const nextJob = result.db.jobs.find((j) => j.id === app.jobId);
          if (prevJob?.status === "open" && nextJob?.status === "closed") {
            pushToast({
              title: "All openings filled — job auto-closed",
              description: `${nextJob.title} has been removed from the candidate portal to prevent ghost listings.`,
              variant: "default",
            });
          }
        }

        if (isLiveSupabase && app) {
          void ensureFreshAccessToken().then((token) => {
            if (!token) return;
            return moveApplicationStageRemote({
              accessToken: token,
              applicationId,
              fromStage: app.stage,
              toStage,
              expectedVersion: app.version,
            })
              .then((res) => {
                if (!res.ok) {
                  pushToast({
                    title: "Sync failed — reloading",
                    description: res.error,
                    variant: "error",
                  });
                  void refreshLiveData({ silent: true });
                } else if (toStage === "joined") {
                  // Silent refresh so DB trigger's status='closed' reflects without flashing
                  void refreshLiveData({ silent: true });
                }
              })
              .catch((err) => {
                pushToast({
                  title: "Database update failed — reloading",
                  description:
                    err instanceof Error ? err.message : "Could not save move.",
                  variant: "error",
                });
                void refreshLiveData({ silent: true });
              });
          });
        }
      }
      return { ok: result.ok, error: result.error };
    },
    [
      db,
      activeRecruiterId,
      isLiveSupabase,
      liveMeta?.currentRecruiterName,
      pushToast,
      refreshLiveData,
    ],
  );

  const createCandidate = useCallback(
    async (
      input: CreateCandidateInput,
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!isLiveSupabase) {
        return {
          ok: false,
          error: "Adding live candidates requires DATA_SOURCE=supabase.",
        };
      }
      const token = await ensureFreshAccessToken();
      const jobUuid = liveMeta?.jobUuidBySlug[input.jobId];
      if (!token || !liveMeta?.agencyId || !jobUuid) {
        return { ok: false, error: "Sign in as a recruiter first." };
      }

      try {
        await createCandidateLive(token, {
          agencyId: liveMeta.agencyId,
          jobUuid,
          changedBy: liveMeta.currentRecruiterName,
          fullName: input.fullName.trim(),
          email: input.email.trim(),
          phone: input.phone.trim(),
          city: input.city.trim(),
          currentTitle: input.currentTitle.trim(),
          expMonths: Math.max(0, Math.round(input.expMonths)),
          noticeDays: Math.max(0, Math.round(input.noticeDays)),
          expectedCtc: input.expectedCtc.trim(),
          skills: input.skills,
        });
        await refreshLiveData({ silent: true });
        pushToast({
          title: "Candidate saved to Supabase",
          description: `${input.fullName.trim()} added to Sourced.`,
          variant: "success",
        });
        return { ok: true };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Could not create candidate.";
        const friendly = msg.includes("23505")
          ? "A candidate with this email already exists in your agency."
          : msg;
        return { ok: false, error: friendly };
      }
    },
    [isLiveSupabase, liveMeta, pushToast, refreshLiveData],
  );

  const createJob = useCallback(
    async (
      input: CreateJobInput,
    ): Promise<{ ok: boolean; error?: string; slug?: string }> => {
      const slugBase = input.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 36);
      const slug = `job-${slugBase || "role"}-${Math.random().toString(36).slice(2, 6)}`;

      if (!isLiveSupabase) {
        let clientId = input.clientId ?? "";
        const nextClients = [...db.clients];
        if (!clientId && input.newClient) {
          clientId = `cl-${Date.now()}`;
          nextClients.push({
            id: clientId,
            name: input.newClient.name.trim(),
            country: input.newClient.country.trim() || "India",
            sector: input.newClient.sector.trim() || "General",
            contactName:
              input.newClient.contactName.trim() || input.newClient.name.trim(),
            contactEmail:
              input.newClient.contactEmail.trim() || "client@example.demo",
          });
        }
        const newJob = {
          id: slug,
          clientId: clientId || nextClients[0]?.id || "cl-1",
          title: input.title.trim(),
          category: input.category.trim() || "General",
          location: input.location.trim() || "Remote",
          openings: Math.max(1, Math.round(input.openings || 1)),
          status: "open" as const,
          assignedRecruiterId: activeRecruiterId,
          createdAt: new Date().toISOString(),
          summary: input.summary.trim(),
          compensation: input.compensation.trim(),
        };
        setDb((prev) => ({
          ...prev,
          clients: nextClients,
          jobs: [newJob, ...prev.jobs],
        }));
        pushToast({
          title: "Job added (in memory)",
          description: `${newJob.title} added to Mandates.`,
          variant: "success",
        });
        return { ok: true, slug };
      }

      const token = await ensureFreshAccessToken();
      if (!token || !liveMeta?.agencyId) {
        return { ok: false, error: "Sign in as a recruiter first." };
      }

      try {
        await createJobLive(token, {
          agencyId: liveMeta.agencyId,
          assignedRecruiterId: liveMeta.currentRecruiterId,
          clientId: input.clientId,
          newClient: input.newClient,
          slug,
          title: input.title.trim(),
          category: input.category.trim(),
          location: input.location.trim(),
          openings: input.openings,
          compensation: input.compensation.trim(),
          summary: input.summary.trim(),
        });
        await refreshLiveData({ silent: true });
        pushToast({
          title: "Job saved to Supabase",
          description: `${input.title.trim()} is now live.`,
          variant: "success",
        });
        return { ok: true, slug };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Could not create job.";
        return { ok: false, error: msg };
      }
    },
    [isLiveSupabase, liveMeta, db.clients, activeRecruiterId, pushToast, refreshLiveData],
  );

  const createShortlist = useCallback(
    (jobId: string, applicationIds: string[]) => {
      const actor =
        liveMeta?.currentRecruiterName ??
        db.recruiters.find((r) => r.id === activeRecruiterId)?.fullName ??
        "Recruiter";
      const { db: nextDb, shortlist } = applyCreateShortlist(
        db,
        jobId,
        applicationIds,
        actor,
      );
      setDb(nextDb);
      setActiveShortlistToken(shortlist.token);

      if (isLiveSupabase) {
        const jobUuid = liveMeta?.jobUuidBySlug[jobId];
        if (liveMeta?.agencyId && jobUuid) {
          void ensureFreshAccessToken().then((token) => {
            if (!token) return;
            return createShortlistLive(token, {
              agencyId: liveMeta.agencyId,
              jobUuid,
              token: shortlist.token,
              createdBy: liveMeta.currentRecruiterId,
              createdByName: actor,
              applicationIds,
            })
              .then(async () => {
                // Auto-promote any selected screened cards in Postgres too
                const screenedMoves = db.applications.filter(
                  (a) => applicationIds.includes(a.id) && a.stage === "screened",
                );
                for (const app of screenedMoves) {
                  const moveRes = await moveApplicationStageRemote({
                    accessToken: token,
                    applicationId: app.id,
                    fromStage: "screened",
                    toStage: "submitted",
                    expectedVersion: app.version,
                    note: "Included in client shortlist link",
                  });
                  if (!moveRes.ok) {
                    throw new Error(
                      moveRes.error ?? "Failed to promote screened candidate.",
                    );
                  }
                }
                await enqueueOutboxEventLive(token, {
                  agencyId: liveMeta.agencyId,
                  eventType: "shortlist.created",
                  aggregateType: "shortlist",
                  aggregateId: shortlist.token,
                  idempotencyKey: `shortlist.created:${shortlist.token}`,
                  payload: {
                    jobId,
                    candidateCount: applicationIds.length,
                  },
                }).catch(() => {
                  pushToast({
                    title: "Outbox event not queued",
                    description:
                      "Shortlist saved, but shortlist.created could not be logged in outbox_events.",
                    variant: "warning",
                  });
                });
                await refreshLiveData({ silent: true });
              })
              .catch((err) => {
                pushToast({
                  title: "Failed to save shortlist in Supabase",
                  description:
                    err instanceof Error ? err.message : "Sync failed.",
                  variant: "error",
                });
                void refreshLiveData({ silent: true });
              });
          });
        }
      }

      pushToast({
        title: isLiveSupabase
          ? "Shortlist saved to Supabase"
          : "Shortlist link created (in memory)",
        description: `${applicationIds.length} candidate(s) ready for client review.`,
        variant: "success",
      });
      return shortlist;
    },
    [
      db,
      activeRecruiterId,
      isLiveSupabase,
      liveMeta,
      pushToast,
      refreshLiveData,
    ],
  );

  const submitShortlistDecisions = useCallback(
    (token: string, updates: ShortlistDecisionUpdate[]) => {
      const shortlist = db.shortlists.find((s) => s.token === token);
      const job = shortlist
        ? db.jobs.find((j) => j.id === shortlist.jobId)
        : undefined;
      const client = job
        ? db.clients.find((c) => c.id === job.clientId)
        : undefined;
      const clientName = client?.contactName ?? "Client reviewer";

      const nextDb = applySubmitShortlistDecisions(
        db,
        token,
        updates,
        clientName,
      );
      setDb(nextDb);

      if (isLiveSupabase) {
        const valid = updates
          .filter(
            (u): u is ShortlistDecisionUpdate & { decision: "accepted" | "rejected" } =>
              u.decision === "accepted" || u.decision === "rejected",
          )
          .map((u) => ({
            applicationId: u.applicationId,
            decision: u.decision,
            comment: u.comment,
          }));

        if (valid.length > 0) {
          void submitShortlistDecisionsRemote(token, valid)
            .then(() => refreshLiveData({ silent: true }))
            .catch((err) => {
              pushToast({
                title: "Failed to submit decisions to Supabase",
                description:
                  err instanceof Error ? err.message : "Sync failed.",
                variant: "error",
              });
            });
        }
      }

      if (shortlist) {
        const previousMap = new Map(
          shortlist.items.map((i) => [i.applicationId, i]),
        );
        const changedDecisions = updates
          .filter((u) => {
            if (u.decision === "pending") return false;
            const prev = previousMap.get(u.applicationId);
            if (!prev) return true;
            return (
              prev.decision !== u.decision ||
              prev.comment.trim() !== u.comment.trim()
            );
          })
          .map((u) => {
            const app = db.applications.find((a) => a.id === u.applicationId);
            const candidate = app
              ? db.candidates.find((c) => c.id === app.candidateId)
              : undefined;
            return {
              candidateName: candidate?.fullName ?? "Candidate",
              decision: u.decision,
              comment: u.comment.trim() || undefined,
            };
          });

        if (changedDecisions.length > 0) {
          const accepted = changedDecisions.filter(
            (d) => d.decision === "accepted",
          ).length;
          const rejected = changedDecisions.filter(
            (d) => d.decision === "rejected",
          ).length;
          const parts: string[] = [];
          if (accepted > 0) parts.push(`${accepted} accepted`);
          if (rejected > 0) parts.push(`${rejected} rejected`);

          const notification: RecruiterNotification = {
            id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            kind: "client_decision",
            title: `${clientName} submitted shortlist feedback`,
            description: `${job?.title ?? "Shortlist"} • ${parts.join(" • ")}`,
            href: job ? `/jobs/${job.id}` : "/dashboard",
            at: new Date().toISOString(),
            read: false,
            decisions: changedDecisions,
          };
          setNotifications((prev) => [notification, ...prev]);
        }
      }
    },
    [db, isLiveSupabase, pushToast, refreshLiveData],
  );

  const markNotificationRead = useCallback(
    (id: string) => {
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
      );
      if (isLiveSupabase) {
        void ensureFreshAccessToken().then((token) => {
          if (token) {
            void markNotificationReadLive(token, id).catch(() => {});
          }
        });
      }
    },
    [isLiveSupabase],
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (isLiveSupabase) {
      const candidateId = !liveMeta?.currentRecruiterId
        ? db.candidates[0]?.id
        : undefined;
      void ensureFreshAccessToken().then((token) => {
        if (!token) return;
        void markAllNotificationsReadLive(token, {
          agencyId: liveMeta?.agencyId,
          candidateId,
        }).catch(() => {});
      });
    }
  }, [isLiveSupabase, liveMeta?.agencyId, liveMeta?.currentRecruiterId, db.candidates]);

  const clearAllNotifications = useCallback(() => {
    const previous = notifications;
    if (previous.length === 0) return;
    setNotifications([]);
    if (isLiveSupabase) {
      const candidateId = !liveMeta?.currentRecruiterId
        ? db.candidates[0]?.id
        : undefined;
      void ensureFreshAccessToken().then((token) => {
        if (!token) {
          setNotifications(previous);
          return;
        }
        void clearNotificationsLive(token, {
          agencyId: liveMeta?.agencyId,
          candidateId,
        }).catch((err) => {
          setNotifications(previous);
          pushToast({
            title: "Could not clear notifications",
            description:
              err instanceof Error ? err.message : "Delete failed in Supabase.",
            variant: "error",
          });
        });
      });
    }
    pushToast({
      title: "Notifications cleared",
      description: isLiveSupabase
        ? "Cleared from your notification queue."
        : "Cleared in memory for this session.",
      variant: "default",
    });
  }, [
    notifications,
    isLiveSupabase,
    liveMeta?.agencyId,
    liveMeta?.currentRecruiterId,
    db.candidates,
    pushToast,
  ]);

  const addNote = useCallback(
    (applicationId: string, body: string) => {
      const author = db.recruiters.find((r) => r.id === activeRecruiterId) ?? {
        id: activeRecruiterId,
        fullName: liveMeta?.currentRecruiterName ?? "Recruiter",
        email: liveUserEmail ?? "",
        role: "recruiter" as const,
        initials: "RC",
      };
      if (!body.trim()) return;
      setDb((prev) => applyAddNote(prev, applicationId, body.trim(), author));

      if (isLiveSupabase && liveMeta?.agencyId) {
        void ensureFreshAccessToken().then((token) => {
          if (!token) return;
          void addNoteLive(token, {
            agencyId: liveMeta.agencyId,
            applicationId,
            authorId: liveMeta.currentRecruiterId,
            authorName: author.fullName,
            body: body.trim(),
          })
            .then(() => refreshLiveData({ silent: true }))
            .catch((err) => {
              pushToast({
                title: "Note save failed",
                description:
                  err instanceof Error ? err.message : "Could not save note.",
                variant: "error",
              });
            });
        });
      }
    },
    [
      db.recruiters,
      activeRecruiterId,
      isLiveSupabase,
      liveMeta,
      liveUserEmail,
      pushToast,
      refreshLiveData,
    ],
  );

  const applyToJob = useCallback(
    async (
      jobId: string,
      candidateId: string,
      jobTitleHint?: string,
    ): Promise<{ ok: boolean; error?: string }> => {
      const targetJob = db.jobs.find((j) => j.id === jobId);
      const resolvedTitle =
        jobTitleHint?.trim() || targetJob?.title || "this role";
      if (targetJob) {
        if (targetJob.status !== "open") {
          return {
            ok: false,
            error: "This job is closed and no longer accepting applications.",
          };
        }
        const joinedCount = db.applications.filter(
          (a) => a.jobId === jobId && a.stage === "joined",
        ).length;
        if (joinedCount >= targetJob.openings) {
          return {
            ok: false,
            error: "All openings for this job have already been filled.",
          };
        }
      }

      const exists =
        db.applications.some(
          (a) => a.jobId === jobId && a.candidateId === candidateId,
        ) || liveMyApplications.some((a) => a.jobSlug === jobId);
      if (exists) {
        return {
          ok: false,
          error: `You have already applied to ${resolvedTitle}.`,
        };
      }

      if (!isLiveSupabase) {
        const now = new Date().toISOString();
        const appId = `app-${Date.now()}`;
        const candName =
          db.candidates.find((c) => c.id === candidateId)?.fullName ??
          "Candidate";
        setDb((prev) => ({
          ...prev,
          applications: [
            {
              id: appId,
              jobId,
              candidateId,
              stage: "sourced",
              stageEnteredAt: now,
              version: 1,
              history: [
                {
                  id: `hist-${appId}-1`,
                  applicationId: appId,
                  fromStage: null,
                  toStage: "sourced",
                  changedBy: "Candidate (Portal)",
                  at: now,
                  note: `Applied to ${resolvedTitle} via job discovery (in memory).`,
                },
              ],
              notes: [],
            },
            ...prev.applications,
          ],
        }));
        setNotifications((prev) => [
          {
            id: `notif-apply-${Date.now()}`,
            kind: "candidate_update",
            title: `Applied to ${resolvedTitle}`,
            description: `${candName} — Track your progress under Applied Jobs.`,
            href: "/jobs/?tab=applied",
            at: now,
            read: false,
          },
          ...prev,
        ]);
        pushToast({
          title: `Applied to ${resolvedTitle}`,
          description: "Track your application anytime under Applied Jobs.",
          variant: "success",
        });
        return { ok: true };
      }

      const token = await ensureFreshAccessToken();
      if (!token) {
        return {
          ok: false,
          error: "Sign in to submit an application in live mode.",
        };
      }

      try {
        let finalTitle = resolvedTitle;
        if (!liveMeta?.currentRecruiterId) {
          const applied = await applyToOpenJobRpcLive(
            token,
            jobId,
            liveMeta?.resumeIdByCandidateId[candidateId],
          );
          if (applied.jobTitle) {
            finalTitle = applied.jobTitle;
          }
          setLiveMyApplications((prev) => [
            {
              id: applied.id,
              jobSlug: applied.jobSlug,
              jobTitle: finalTitle,
              clientName: applied.clientName ?? "Hiring Partner",
              location: applied.location ?? "",
              category: "",
              compensation: "",
              jobStatus: "open",
              stage: applied.stage,
              stageEnteredAt: new Date().toISOString(),
            },
            ...prev.filter((item) => item.jobSlug !== applied.jobSlug),
          ]);
        } else {
          const jobUuid = liveMeta.jobUuidBySlug[jobId];
          if (!liveMeta.agencyId || !jobUuid) {
            return {
              ok: false,
              error: "Job could not be resolved in live mode.",
            };
          }
          await applyToJobLive(token, {
            agencyId: liveMeta.agencyId,
            jobUuid,
            candidateId,
            changedBy: liveMeta.currentRecruiterName || "Candidate",
          });
        }
        // Silent refresh avoids flipping liveStatus to "loading" (no page flash!)
        await refreshLiveData({ silent: true });
        pushToast({
          title: `Applied to ${finalTitle}`,
          description: "Track progress anytime under Applied Jobs or the notification bell.",
          variant: "success",
        });
        return { ok: true };
      } catch (err) {
        const raw =
          err instanceof Error ? err.message : "Could not submit application.";
        const friendly = raw.includes("23505")
          ? `You have already applied to ${resolvedTitle}.`
          : raw;
        return { ok: false, error: friendly };
      }
    },
    [
      db.applications,
      db.candidates,
      db.jobs,
      isLiveSupabase,
      liveMeta,
      liveMyApplications,
      pushToast,
      refreshLiveData,
    ],
  );

  const scheduleInterview = useCallback(
    async (
      applicationId: string,
      scheduledAtIso: string,
      summaryNote?: string,
      details?: {
        mode?: InterviewMode;
        durationMinutes?: number;
        meetingUrl?: string;
        interviewerName?: string;
      },
    ): Promise<{ ok: boolean; error?: string }> => {
      const parsed = new Date(scheduledAtIso);
      if (Number.isNaN(parsed.getTime())) {
        return { ok: false, error: "Select a valid interview date and time." };
      }
      const iso = parsed.toISOString();
      const mode: InterviewMode = details?.mode ?? "video";
      const durationMinutes = details?.durationMinutes ?? 45;
      const meetingUrl = details?.meetingUrl?.trim() || "";
      const interviewerName =
        details?.interviewerName?.trim() ||
        liveMeta?.currentRecruiterName ||
        "";

      const app = db.applications.find((a) => a.id === applicationId);
      const job = app ? db.jobs.find((j) => j.id === app.jobId) : undefined;
      const cand = app
        ? db.candidates.find((c) => c.id === app.candidateId)
        : undefined;
      const jobLabel = job?.title ?? "your application";
      const slotLabel = parsed.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      });

      setDb((prev) => ({
        ...prev,
        applications: prev.applications.map((item) =>
          item.id === applicationId ? { ...item, interviewAt: iso } : item,
        ),
      }));

      if (summaryNote?.trim()) {
        addNote(applicationId, summaryNote.trim());
      }

      if (!isLiveSupabase && app) {
        setNotifications((prev) => [
          {
            id: `notif-iv-${Date.now()}`,
            kind: "candidate_update",
            title: `Interview scheduled: ${jobLabel}`,
            description: `${cand?.fullName ?? "Candidate"} • ${slotLabel} IST`,
            href: "/jobs/?tab=applied",
            at: new Date().toISOString(),
            read: false,
          },
          ...prev,
        ]);
      }

      if (isLiveSupabase) {
        const token = await ensureFreshAccessToken();
        if (!token) {
          return { ok: false, error: "Sign in as a recruiter first." };
        }
        try {
          await scheduleInterviewLive(token, applicationId, iso);
          if (liveMeta?.agencyId && app) {
            // Cancel any previous active interview so rescheduling never leaves duplicate scheduled rows.
            await cancelActiveInterviewsLive(token, applicationId).catch(() => {
              pushToast({
                title: "Previous interview slot not closed",
                description:
                  "New time saved, but an older scheduled row could not be marked cancelled.",
                variant: "warning",
              });
            });
            let createdInterviewId: string | undefined;
            try {
              const createdRows = await createInterviewRecordLive(token, {
                agencyId: liveMeta.agencyId,
                applicationId,
                scheduledAtIso: iso,
                durationMinutes,
                mode,
                meetingUrl,
                interviewerName,
                createdBy: liveMeta.currentRecruiterId,
              });
              createdInterviewId = createdRows[0]?.id;
            } catch {
              pushToast({
                title: "Interview record sync failed",
                description:
                  "Time saved on the application, but public.interviews could not be updated.",
                variant: "warning",
              });
            }
            const idempotencyKey = createdInterviewId
              ? `interview.scheduled:${createdInterviewId}`
              : `interview.scheduled:${applicationId}:${iso}:${Date.now()}`;
            await enqueueOutboxEventLive(token, {
              agencyId: liveMeta.agencyId,
              eventType: "interview.scheduled",
              aggregateType: "application",
              aggregateId: applicationId,
              idempotencyKey,
              payload: {
                scheduledAt: iso,
                mode,
                durationMinutes,
                hasMeetingUrl: Boolean(meetingUrl),
              },
            }).catch(() => {
              pushToast({
                title: "Outbox event not queued",
                description:
                  "Interview saved, but interview.scheduled could not be logged in outbox_events.",
                variant: "warning",
              });
            });
            await insertNotificationLive(token, {
              agencyId: liveMeta.agencyId,
              recipientCandidateId: app.candidateId,
              kind: "candidate_update",
              title: `Interview scheduled: ${jobLabel}`,
              description: `Scheduled for ${slotLabel} IST. Check Applied Jobs for details.`,
              href: "/jobs/?tab=applied",
            }).catch(() => {
              pushToast({
                title: "Candidate alert not saved",
                description:
                  "Interview saved, but the candidate notification could not be recorded.",
                variant: "warning",
              });
            });
          }
          await refreshLiveData({ silent: true });
        } catch (err) {
          void refreshLiveData({ silent: true });
          return {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : "Could not save interview date.",
          };
        }
      }

      pushToast({
        title: `Interview scheduled${job ? `: ${job.title}` : ""}`,
        description: `${cand ? `${cand.fullName} • ` : ""}${slotLabel} IST — updated on timeline and Today list.`,
        variant: "success",
      });
      return { ok: true };
    },
    [
      addNote,
      db.applications,
      db.candidates,
      db.jobs,
      isLiveSupabase,
      liveMeta?.agencyId,
      liveMeta?.currentRecruiterId,
      liveMeta?.currentRecruiterName,
      pushToast,
      refreshLiveData,
    ],
  );

  const cancelInterview = useCallback(
    async (
      applicationId: string,
    ): Promise<{ ok: boolean; error?: string }> => {
      const app = db.applications.find((a) => a.id === applicationId);
      const job = app ? db.jobs.find((j) => j.id === app.jobId) : undefined;
      const cand = app
        ? db.candidates.find((c) => c.id === app.candidateId)
        : undefined;
      const jobLabel = job?.title ?? "your application";

      setDb((prev) => ({
        ...prev,
        applications: prev.applications.map((item) =>
          item.id === applicationId
            ? { ...item, interviewAt: undefined }
            : item,
        ),
      }));
      addNote(applicationId, "Interview cancelled");

      if (!isLiveSupabase && app) {
        setNotifications((prev) => [
          {
            id: `notif-iv-cancel-${Date.now()}`,
            kind: "candidate_update",
            title: `Interview cancelled: ${jobLabel}`,
            description: `${cand?.fullName ?? "Candidate"} — slot cleared.`,
            href: "/jobs/?tab=applied",
            at: new Date().toISOString(),
            read: false,
          },
          ...prev,
        ]);
      }

      if (isLiveSupabase) {
        const token = await ensureFreshAccessToken();
        if (!token) {
          return { ok: false, error: "Sign in as a recruiter first." };
        }
        try {
          await scheduleInterviewLive(token, applicationId, null);
          if (liveMeta?.agencyId && app) {
            await cancelActiveInterviewsLive(token, applicationId).catch(() => {
              pushToast({
                title: "Interview record not closed",
                description:
                  "Slot cleared on application, but public.interviews status could not be updated.",
                variant: "warning",
              });
            });
            await enqueueOutboxEventLive(token, {
              agencyId: liveMeta.agencyId,
              eventType: "interview.cancelled",
              aggregateType: "application",
              aggregateId: applicationId,
              idempotencyKey: `interview.cancelled:${applicationId}:${Date.now()}`,
              payload: {
                previousInterviewAt: app.interviewAt ?? null,
              },
            }).catch(() => {
              pushToast({
                title: "Outbox event not queued",
                description:
                  "Interview cancelled, but interview.cancelled could not be logged in outbox_events.",
                variant: "warning",
              });
            });
            await insertNotificationLive(token, {
              agencyId: liveMeta.agencyId,
              recipientCandidateId: app.candidateId,
              kind: "candidate_update",
              title: `Interview cancelled: ${jobLabel}`,
              description: "The previously scheduled slot was cleared by the recruiting team.",
              href: "/jobs/?tab=applied",
            }).catch(() => {
              pushToast({
                title: "Candidate alert not saved",
                description:
                  "Interview cancelled, but the candidate notification could not be recorded.",
                variant: "warning",
              });
            });
          }
          await refreshLiveData({ silent: true });
        } catch (err) {
          void refreshLiveData({ silent: true });
          return {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : "Could not cancel interview.",
          };
        }
      }

      pushToast({
        title: `Interview cancelled${job ? `: ${job.title}` : ""}`,
        description: `${cand ? `${cand.fullName} — ` : ""}slot cleared from timeline and Today list.`,
        variant: "default",
      });
      return { ok: true };
    },
    [
      addNote,
      db.applications,
      db.candidates,
      db.jobs,
      isLiveSupabase,
      liveMeta?.agencyId,
      pushToast,
      refreshLiveData,
    ],
  );

  const confirmCandidateResume = useCallback(
    (candidateId: string) => {
      setDb((prev) => applyConfirmCandidateResume(prev, candidateId));

      if (isLiveSupabase) {
        const resumeId = liveMeta?.resumeIdByCandidateId[candidateId];
        if (resumeId) {
          void ensureFreshAccessToken().then((token) => {
            if (!token) return;
            void confirmResumeLive(
              token,
              resumeId,
              liveMeta?.currentRecruiterName ?? "Recruiter",
            ).catch((err) => {
              pushToast({
                title: "Resume confirm sync failed",
                description: err instanceof Error ? err.message : "Sync failed.",
                variant: "error",
              });
            });
          });
        }
      }

      pushToast({
        title: "Parsed resume confirmed",
        description: "AI-extracted fields marked verified by recruiter.",
        variant: "success",
      });
    },
    [isLiveSupabase, liveMeta, pushToast],
  );

  const uploadCandidateResume = useCallback(
    async (
      candidateId: string,
      file: File,
      consentAccepted: boolean,
    ): Promise<{
      ok: boolean;
      error?: string;
      fileName?: string;
      storagePath?: string;
    }> => {
      const consent = validateConsentRecord({
        accepted: consentAccepted,
        version: portalSession.consentVersion,
      });
      if (!consent.ok) {
        return { ok: false, error: consent.error };
      }

      const inferredMime =
        file.type ||
        (file.name.toLowerCase().endsWith(".docx")
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          : "application/pdf");

      const check = validateResumeUpload({
        fileName: file.name,
        mimeType: inferredMime,
        sizeBytes: file.size,
      });
      if (!check.ok) {
        return { ok: false, error: check.error };
      }

      if (!isLiveSupabase) {
        return { ok: true, fileName: file.name };
      }

      const token = await ensureFreshAccessToken();
      if (!token || !liveMeta?.agencyId) {
        return {
          ok: false,
          error: "Sign in via /login before uploading a resume to private storage.",
        };
      }

      const storagePath = buildSafeResumeStoragePath({
        agencyId: liveMeta.agencyId,
        candidateId,
        fileName: file.name,
      });
      const existing = db.candidates.find((c) => c.id === candidateId);

      try {
        await uploadResumeFileLive(token, storagePath, file, inferredMime);
        const consentRes = await recordConsentRemote({
          accessToken: token,
          agencyId: liveMeta.agencyId,
          candidateId,
          consentVersion: portalSession.consentVersion,
          accepted: true,
          source: "candidate_portal",
        });
        if (!consentRes.ok) {
          throw new Error(consentRes.error);
        }
        const priorSummary = existing?.parsedResume.summary?.trim() ?? "";
        const cleanSummary =
          priorSummary &&
          priorSummary.toLowerCase() !== "resume not uploaded yet."
            ? priorSummary
            : "Resume uploaded to private storage — review and confirm extracted details.";
        await insertParsedResumeLive(token, {
          agencyId: liveMeta.agencyId,
          candidateId,
          storagePath,
          fileName: file.name,
          mimeType: inferredMime,
          fileSizeBytes: file.size,
          summary: cleanSummary,
          skills: existing?.skills ?? [],
        });
        // Only recruiters have INSERT access on public.outbox_events under RLS.
        if (liveMeta.currentRecruiterId) {
          await enqueueOutboxEventLive(token, {
            agencyId: liveMeta.agencyId,
            eventType: "resume.uploaded",
            aggregateType: "candidate",
            aggregateId: candidateId,
            idempotencyKey: `resume.uploaded:${candidateId}:${storagePath}`,
            payload: {
              fileName: file.name,
              mimeType: inferredMime,
              sizeBytes: file.size,
            },
          }).catch(() => {
            pushToast({
              title: "Outbox event not queued",
              description:
                "Resume uploaded, but resume.uploaded could not be logged in outbox_events.",
              variant: "warning",
            });
          });
        }
        await refreshLiveData({ silent: true });
        pushToast({
          title: "Resume saved to private storage",
          description: `${file.name} uploaded with consent recorded. Review fields and click Confirm & save profile.`,
          variant: "success",
        });
        return { ok: true, fileName: file.name, storagePath };
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Failed to upload resume to Supabase Storage.";
        return { ok: false, error: msg };
      }
    },
    [
      isLiveSupabase,
      liveMeta,
      db.candidates,
      portalSession.consentVersion,
      pushToast,
      refreshLiveData,
    ],
  );

  const updateCandidateProfile = useCallback(
    (
      candidateId: string,
      patch: Partial<
        Pick<
          Candidate,
          "fullName" | "city" | "currentRole" | "noticeDays" | "expectedCtc" | "skills"
        >
      > & { fileName?: string },
    ) => {
      setDb((prev) => applyUpdateCandidateProfile(prev, candidateId, patch));

      if (isLiveSupabase) {
        void ensureFreshAccessToken().then((token) => {
          if (!token) return;
          void updateCandidateProfileLive(token, candidateId, {
            fullName: patch.fullName,
            currentTitle: patch.currentRole,
            city: patch.city,
            noticeDays: patch.noticeDays,
            expectedCtc: patch.expectedCtc,
            skills: patch.skills,
          })
            .then(() => {
              // Only recruiters may mark parsed resumes confirmed via RLS
              const resumeId = liveMeta?.currentRecruiterId
                ? liveMeta.resumeIdByCandidateId[candidateId]
                : undefined;
              if (resumeId) {
                return confirmResumeLive(
                  token,
                  resumeId,
                  liveMeta?.currentRecruiterName ?? "Recruiter",
                );
              }
            })
            .then(() => refreshLiveData({ silent: true }))
            .catch((err) => {
              pushToast({
                title: "Could not save profile to Supabase",
                description:
                  err instanceof Error ? err.message : "Database update failed.",
                variant: "error",
              });
            });
        });
      }

      pushToast({
        title: isLiveSupabase ? "Profile saved & confirmed" : "Profile updated",
        description: isLiveSupabase
          ? "Saved directly to Supabase."
          : "Saved to in-memory demo store for this session.",
        variant: "success",
      });
    },
    [pushToast, isLiveSupabase, liveMeta, refreshLiveData],
  );

  const signInPortal = useCallback(
    (method: "google" | "email") => {
      setPortalSession((prev) => ({
        ...prev,
        signedIn: true,
        authMethod: method,
        consentAccepted: true,
        consentGivenAt: new Date().toISOString(),
      }));
      pushToast({
        title:
          method === "google"
            ? "Signed in with Google (mocked)"
            : "Magic link verified (mocked)",
        description:
          "Consent v1.0 recorded for Meera Krishnan (sample profile).",
        variant: "success",
      });
    },
    [pushToast],
  );

  const signOutPortal = useCallback(() => {
    setPortalSession((prev) => ({
      ...prev,
      signedIn: false,
      authMethod: null,
    }));
  }, []);

  const resetDemoData = useCallback(() => {
    if (isLiveSupabase) return;
    setDb(initMockDatabase());
    setActiveShortlistToken("demo-shortlist-01");
    setNotifications([]);
    setPortalSession({
      signedIn: false,
      candidateId: "cand-01",
      authMethod: null,
      consentAccepted: false,
      consentVersion: "consent-v1.0 (Dec 2026)",
      consentGivenAt: null,
    });
    pushToast({
      title: "Sample data reset",
      description:
        "All pipeline moves reverted to the initial 30-candidate snapshot.",
      variant: "default",
    });
  }, [pushToast, isLiveSupabase]);

  const ensureCandidateSelfProfile = useCallback(
    async (
      consentVersion = "consent-v1.0 (Dec 2026)",
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!isLiveSupabase) return { ok: true };
      const token = await ensureFreshAccessToken();
      if (!token) {
        return { ok: false, error: "Sign in required." };
      }
      try {
        await ensureCandidateProfileLive(token, { consentVersion });
        await refreshLiveData({ silent: true });
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Could not create candidate profile.",
        };
      }
    },
    [isLiveSupabase, refreshLiveData],
  );

  const liveIsRecruiter =
    isLiveSupabase && liveStatus === "connected"
      ? Boolean(liveMeta?.currentRecruiterId)
      : role === "recruiter";

  const myApplications = useMemo<MyApplicationItem[]>(() => {
    if (isLiveSupabase && liveStatus === "connected" && !liveIsRecruiter) {
      return liveMyApplications;
    }
    const cand =
      db.candidates.find((c) => c.id === portalSession.candidateId) ??
      db.candidates[0];
    if (!cand) return [];
    return db.applications
      .filter((a) => a.candidateId === cand.id)
      .map((app) => {
        const job = db.jobs.find((j) => j.id === app.jobId);
        const client = job
          ? db.clients.find((c) => c.id === job.clientId)
          : undefined;
        return {
          id: app.id,
          jobSlug: app.jobId,
          jobTitle: job?.title ?? "Role",
          clientName: client?.name ?? "Hiring Partner",
          location: job?.location ?? "",
          category: job?.category ?? "",
          compensation: job?.compensation ?? "",
          jobStatus: job?.status ?? "open",
          stage: app.stage,
          stageEnteredAt: app.stageEnteredAt,
          interviewAt: app.interviewAt,
        };
      })
      .sort(
        (a, b) =>
          new Date(b.stageEnteredAt).getTime() -
          new Date(a.stageEnteredAt).getTime(),
      );
  }, [
    isLiveSupabase,
    liveStatus,
    liveIsRecruiter,
    liveMyApplications,
    db.candidates,
    db.applications,
    db.jobs,
    db.clients,
    portalSession.candidateId,
  ]);

  const value = useMemo<DemoStoreValue>(
    () => ({
      db,
      isLiveSupabase,
      liveStatus,
      liveUserEmail,
      liveAgencyId: liveMeta?.agencyId ?? null,
      liveRecruiterName: liveMeta?.currentRecruiterName ?? null,
      liveIsRecruiter,
      liveError,
      myApplications,
      refreshLiveData,
      ensureCandidateSelfProfile,
      signOutLive,
      role,
      setRole,
      activeRecruiterId,
      activeShortlistToken,
      setActiveShortlistToken,
      portalSession,
      signInPortal,
      signOutPortal,
      dashboard,
      getPipeline,
      moveStage,
      createCandidate,
      createJob,
      createShortlist,
      submitShortlistDecisions,
      addNote,
      applyToJob,
      scheduleInterview,
      cancelInterview,
      confirmCandidateResume,
      uploadCandidateResume,
      updateCandidateProfile,
      resetDemoData,
      notifications,
      markNotificationRead,
      markAllNotificationsRead,
      clearAllNotifications,
      toasts,
      pushToast,
      dismissToast,
    }),
    [
      db,
      isLiveSupabase,
      liveStatus,
      liveUserEmail,
      liveMeta?.agencyId,
      liveMeta?.currentRecruiterName,
      liveIsRecruiter,
      liveError,
      myApplications,
      refreshLiveData,
      ensureCandidateSelfProfile,
      signOutLive,
      role,
      setRole,
      activeRecruiterId,
      activeShortlistToken,
      portalSession,
      signInPortal,
      signOutPortal,
      dashboard,
      getPipeline,
      moveStage,
      createCandidate,
      createJob,
      createShortlist,
      submitShortlistDecisions,
      addNote,
      applyToJob,
      scheduleInterview,
      cancelInterview,
      confirmCandidateResume,
      uploadCandidateResume,
      updateCandidateProfile,
      resetDemoData,
      notifications,
      markNotificationRead,
      markAllNotificationsRead,
      clearAllNotifications,
      toasts,
      pushToast,
      dismissToast,
    ],
  );

  return (
    <DemoStoreContext.Provider value={value}>
      {children}
    </DemoStoreContext.Provider>
  );
}

export function useDemoStore(): DemoStoreValue {
  const ctx = useContext(DemoStoreContext);
  if (!ctx) {
    throw new Error("useDemoStore must be used inside DemoStoreProvider");
  }
  return ctx;
}
