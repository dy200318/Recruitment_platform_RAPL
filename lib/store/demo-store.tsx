"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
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
import type {
  Candidate,
  DashboardSummary,
  DemoRole,
  PipelineData,
  Shortlist,
  Stage,
} from "@/lib/types";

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

interface DemoStoreValue {
  db: MockDatabase;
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
  createShortlist: (jobId: string, applicationIds: string[]) => Shortlist;
  submitShortlistDecisions: (
    token: string,
    updates: ShortlistDecisionUpdate[],
  ) => void;
  addNote: (applicationId: string, body: string) => void;
  confirmCandidateResume: (candidateId: string) => void;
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
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;
}

const DemoStoreContext = createContext<DemoStoreValue | null>(null);

export function DemoStoreProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<MockDatabase>(() => initMockDatabase());
  const [role, setRoleState] = useState<DemoRole>("recruiter");
  const [activeShortlistToken, setActiveShortlistToken] = useState("demo-shortlist-01");
  const [portalSession, setPortalSession] = useState<PortalSession>({
    signedIn: false,
    candidateId: "cand-01",
    authMethod: null,
    consentAccepted: false,
    consentVersion: "consent-v1.0 (Dec 2026)",
    consentGivenAt: null,
  });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const activeRecruiterId = db.recruiters[0]?.id ?? "rec-1";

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

  const setRole = useCallback(
    (nextRole: DemoRole) => {
      setRoleState(nextRole);
      const label =
        nextRole === "recruiter"
          ? "Recruiter (Asha Nair)"
          : nextRole === "client"
            ? "Client (Dr. Katrin Weber)"
            : "Candidate (Portal view)";
      pushToast({
        title: `Viewing as ${label}`,
        description: "Demo role switcher — no login required in Stage A.",
        variant: "default",
      });
    },
    [pushToast],
  );

  const dashboard = useMemo(() => computeDashboardSummary(db), [db]);

  const getPipeline = useCallback(
    (jobId: string) => computePipelineData(db, jobId),
    [db],
  );

  const moveStage = useCallback(
    (applicationId: string, toStage: Stage) => {
      const actor =
        db.recruiters.find((r) => r.id === activeRecruiterId)?.fullName ??
        "Recruiter";
      const result = applyMoveStage(db, applicationId, toStage, actor);
      if (result.ok) {
        setDb(result.db);
      }
      return { ok: result.ok, error: result.error };
    },
    [db, activeRecruiterId],
  );

  const createShortlist = useCallback(
    (jobId: string, applicationIds: string[]) => {
      const actor =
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
      pushToast({
        title: "Shortlist link created (in memory)",
        description: `${applicationIds.length} candidate(s) ready for client review.`,
        variant: "success",
      });
      return shortlist;
    },
    [db, activeRecruiterId, pushToast],
  );

  const submitShortlistDecisions = useCallback(
    (token: string, updates: ShortlistDecisionUpdate[]) => {
      setDb((prev) => {
        const shortlist = prev.shortlists.find((s) => s.token === token);
        const job = shortlist
          ? prev.jobs.find((j) => j.id === shortlist.jobId)
          : undefined;
        const client = job
          ? prev.clients.find((c) => c.id === job.clientId)
          : undefined;
        const clientName = client?.contactName ?? "Client reviewer";
        return applySubmitShortlistDecisions(prev, token, updates, clientName);
      });
    },
    [],
  );

  const addNote = useCallback(
    (applicationId: string, body: string) => {
      const author = db.recruiters.find((r) => r.id === activeRecruiterId);
      if (!author || !body.trim()) return;
      setDb((prev) => applyAddNote(prev, applicationId, body.trim(), author));
    },
    [db.recruiters, activeRecruiterId],
  );

  const confirmCandidateResume = useCallback(
    (candidateId: string) => {
      setDb((prev) => applyConfirmCandidateResume(prev, candidateId));
      pushToast({
        title: "Parsed resume confirmed",
        description: "AI-extracted fields marked verified by recruiter.",
        variant: "success",
      });
    },
    [pushToast],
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
      pushToast({
        title: "Profile updated",
        description: "Saved to in-memory demo store for this session.",
        variant: "success",
      });
    },
    [pushToast],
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
        description: "Consent v1.0 recorded for Meera Krishnan (sample profile).",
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
    setDb(initMockDatabase());
    setActiveShortlistToken("demo-shortlist-01");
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
      description: "All pipeline moves reverted to the initial 30-candidate snapshot.",
      variant: "default",
    });
  }, [pushToast]);

  const value = useMemo<DemoStoreValue>(
    () => ({
      db,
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
      createShortlist,
      submitShortlistDecisions,
      addNote,
      confirmCandidateResume,
      updateCandidateProfile,
      resetDemoData,
      toasts,
      pushToast,
      dismissToast,
    }),
    [
      db,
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
      createShortlist,
      submitShortlistDecisions,
      addNote,
      confirmCandidateResume,
      updateCandidateProfile,
      resetDemoData,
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
