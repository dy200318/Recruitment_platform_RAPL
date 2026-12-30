import {
  ALL_STAGES,
  canIncludeInShortlist,
  canMoveStage,
  getStageMoveError,
} from "@/lib/rules/stages";
import { daysBetween } from "@/lib/utils";
import type {
  Application,
  Candidate,
  Client,
  DashboardSummary,
  Job,
  PipelineCardData,
  PipelineData,
  Recruiter,
  Shortlist,
  ShortlistDecision,
  Stage,
} from "@/lib/types";
import { createInitialSeedData } from "./seed";

export interface MockDatabase {
  recruiters: Recruiter[];
  clients: Client[];
  jobs: Job[];
  candidates: Candidate[];
  applications: Application[];
  shortlists: Shortlist[];
}

export function initMockDatabase(): MockDatabase {
  return createInitialSeedData();
}

export function emptyStageCounts(): Record<Stage, number> {
  return ALL_STAGES.reduce(
    (acc, stage) => {
      acc[stage] = 0;
      return acc;
    },
    {} as Record<Stage, number>,
  );
}

export function computeDashboardSummary(db: MockDatabase): DashboardSummary {
  const openJobs = db.jobs.filter((j) => j.status === "open");
  const activeStages = new Set<Stage>([
    "sourced",
    "screened",
    "submitted",
    "client_shortlisted",
    "interview",
    "offer",
  ]);

  const candidatesInPipeline = db.applications.filter((a) =>
    activeStages.has(a.stage),
  ).length;

  const interviewsThisWeek = db.applications.filter(
    (a) => a.stage === "interview",
  ).length;

  const joiningsThisMonth = db.applications.filter(
    (a) => a.stage === "joined",
  ).length;

  const jobRows = db.jobs.map((job) => {
    const client = db.clients.find((c) => c.id === job.clientId)!;
    const recruiter = db.recruiters.find((r) => r.id === job.assignedRecruiterId)!;
    const jobApps = db.applications.filter((a) => a.jobId === job.id);
    const stageCounts = emptyStageCounts();
    for (const app of jobApps) {
      stageCounts[app.stage] += 1;
    }
    return {
      job,
      client,
      recruiter,
      totalApplications: jobApps.length,
      stageCounts,
    };
  });

  const upcomingInterviews = db.applications
    .filter((a) => a.stage === "interview" && a.interviewAt)
    .sort((a, b) => (a.interviewAt ?? "").localeCompare(b.interviewAt ?? ""))
    .map((application) => {
      const candidate = db.candidates.find((c) => c.id === application.candidateId)!;
      const job = db.jobs.find((j) => j.id === application.jobId)!;
      const client = db.clients.find((c) => c.id === job.clientId)!;
      return { application, candidate, job, client };
    });

  const pendingShortlists = db.shortlists
    .map((shortlist) => {
      const job = db.jobs.find((j) => j.id === shortlist.jobId)!;
      const client = db.clients.find((c) => c.id === job.clientId)!;
      const pendingCount = shortlist.items.filter((i) => i.decision === "pending").length;
      return {
        shortlist,
        job,
        client,
        pendingCount,
        totalCount: shortlist.items.length,
      };
    })
    .filter((s) => s.pendingCount > 0);

  return {
    openJobsCount: openJobs.length,
    candidatesInPipeline,
    interviewsThisWeek,
    joiningsThisMonth,
    jobRows,
    upcomingInterviews,
    pendingShortlists,
  };
}

export function computePipelineData(
  db: MockDatabase,
  jobId: string,
): PipelineData | null {
  const job = db.jobs.find((j) => j.id === jobId);
  if (!job) return null;

  const client = db.clients.find((c) => c.id === job.clientId)!;
  const recruiter = db.recruiters.find((r) => r.id === job.assignedRecruiterId)!;
  const pendingShortlist = db.shortlists.find(
    (s) => s.jobId === jobId && s.items.some((i) => i.decision === "pending"),
  );

  const decisionMap = new Map<string, ShortlistDecision>();
  // Iterate oldest -> newest so the latest shortlist decision wins for each card
  const jobShortlists = [...db.shortlists]
    .filter((sl) => sl.jobId === jobId)
    .reverse();
  for (const s of jobShortlists) {
    for (const item of s.items) {
      decisionMap.set(item.applicationId, item.decision);
    }
  }

  const columns = ALL_STAGES.reduce(
    (acc, stage) => {
      acc[stage] = [];
      return acc;
    },
    {} as Record<Stage, PipelineCardData[]>,
  );

  for (const application of db.applications.filter((a) => a.jobId === jobId)) {
    const candidate = db.candidates.find((c) => c.id === application.candidateId);
    if (!candidate) continue;
    const rawDecision = decisionMap.get(application.id);
    // Only show "Awaiting client" while the candidate is actively in Submitted
    const shortlistDecision =
      rawDecision === "pending" && application.stage !== "submitted"
        ? undefined
        : rawDecision;
    columns[application.stage].push({
      application,
      candidate,
      daysInStage: daysBetween(application.stageEnteredAt),
      shortlistDecision,
    });
  }

  return {
    job,
    client,
    recruiter,
    columns,
    pendingShortlist,
  };
}

export interface MoveStageResult {
  ok: boolean;
  error?: string;
  db: MockDatabase;
}

export function applyMoveStage(
  db: MockDatabase,
  applicationId: string,
  toStage: Stage,
  changedBy: string,
): MoveStageResult {
  const target = db.applications.find((a) => a.id === applicationId);
  if (!target) {
    return { ok: false, error: "Application not found.", db };
  }

  if (target.stage === toStage) {
    return { ok: true, db };
  }

  if (!canMoveStage(target.stage, toStage)) {
    return {
      ok: false,
      error: getStageMoveError(target.stage, toStage) ?? "Move not allowed.",
      db,
    };
  }

  const now = new Date().toISOString();
  const updatedApplications = db.applications.map((app) => {
    if (app.id !== applicationId) return app;
    return {
      ...app,
      stage: toStage,
      stageEnteredAt: now,
      version: app.version + 1,
      history: [
        ...app.history,
        {
          id: `hist-${app.id}-${app.version + 1}`,
          applicationId: app.id,
          fromStage: app.stage,
          toStage,
          changedBy,
          at: now,
        },
      ],
    };
  });

  // Anti-ghost-job rule: auto-close open mandates once joined count reaches openings
  const updatedJobs =
    toStage === "joined"
      ? db.jobs.map((job) => {
          if (job.id !== target.jobId || job.status !== "open") return job;
          const joinedCount = updatedApplications.filter(
            (a) => a.jobId === job.id && a.stage === "joined",
          ).length;
          return joinedCount >= job.openings
            ? { ...job, status: "closed" as const }
            : job;
        })
      : db.jobs;

  return {
    ok: true,
    db: {
      ...db,
      jobs: updatedJobs,
      applications: updatedApplications,
    },
  };
}

export function applyCreateShortlist(
  db: MockDatabase,
  jobId: string,
  applicationIds: string[],
  createdBy: string,
): { db: MockDatabase; shortlist: Shortlist } {
  const id = `shortlist-${Date.now()}`;
  const token = `demo-sl-${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date();
  const nowIso = now.toISOString();
  const expires = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

  // Guard: only allow Screened or Submitted candidates into a client review shortlist
  const eligibleIds = applicationIds.filter((appId) => {
    const app = db.applications.find((a) => a.id === appId && a.jobId === jobId);
    return app ? canIncludeInShortlist(app.stage) : false;
  });
  const eligibleSet = new Set(eligibleIds);

  // Auto-promote selected Screened candidates -> Submitted
  const updatedApplications = db.applications.map((app) => {
    if (!eligibleSet.has(app.id) || app.stage !== "screened") return app;
    return {
      ...app,
      stage: "submitted" as Stage,
      stageEnteredAt: nowIso,
      version: app.version + 1,
      history: [
        ...app.history,
        {
          id: `hist-${app.id}-${app.version + 1}`,
          applicationId: app.id,
          fromStage: "screened" as Stage,
          toStage: "submitted" as Stage,
          changedBy: createdBy,
          at: nowIso,
          note: `Submitted for client review via shortlist link ${token}.`,
        },
      ],
    };
  });

  const shortlist: Shortlist = {
    id,
    token,
    jobId,
    createdBy,
    createdAt: nowIso,
    expiresAt: expires.toISOString(),
    items: eligibleIds.map((applicationId) => ({
      applicationId,
      decision: "pending",
      comment: "",
    })),
  };

  return {
    shortlist,
    db: {
      ...db,
      applications: updatedApplications,
      shortlists: [shortlist, ...db.shortlists],
    },
  };
}

export function applyAddNote(
  db: MockDatabase,
  applicationId: string,
  body: string,
  author: Recruiter,
): MockDatabase {
  const now = new Date().toISOString();
  return {
    ...db,
    applications: db.applications.map((app) => {
      if (app.id !== applicationId) return app;
      return {
        ...app,
        notes: [
          ...app.notes,
          {
            id: `note-${Date.now()}`,
            applicationId,
            body,
            authorId: author.id,
            authorName: author.fullName,
            at: now,
          },
        ],
      };
    }),
  };
}

export function applyConfirmCandidateResume(
  db: MockDatabase,
  candidateId: string,
): MockDatabase {
  return {
    ...db,
    candidates: db.candidates.map((cand) => {
      if (cand.id !== candidateId) return cand;
      return {
        ...cand,
        parsedResume: {
          ...cand.parsedResume,
          confirmed: true,
        },
      };
    }),
  };
}

export function applyUpdateCandidateProfile(
  db: MockDatabase,
  candidateId: string,
  patch: Partial<
    Pick<
      Candidate,
      "fullName" | "city" | "currentRole" | "noticeDays" | "expectedCtc" | "skills"
    >
  > & { fileName?: string },
): MockDatabase {
  return {
    ...db,
    candidates: db.candidates.map((cand) => {
      if (cand.id !== candidateId) return cand;
      return {
        ...cand,
        ...(patch.fullName !== undefined ? { fullName: patch.fullName } : {}),
        ...(patch.city !== undefined ? { city: patch.city } : {}),
        ...(patch.currentRole !== undefined
          ? { currentRole: patch.currentRole }
          : {}),
        ...(patch.noticeDays !== undefined
          ? { noticeDays: patch.noticeDays }
          : {}),
        ...(patch.expectedCtc !== undefined
          ? { expectedCtc: patch.expectedCtc }
          : {}),
        ...(patch.skills !== undefined ? { skills: patch.skills } : {}),
        parsedResume: {
          ...cand.parsedResume,
          ...(patch.fileName ? { fileName: patch.fileName } : {}),
          ...(patch.skills !== undefined ? { skills: patch.skills } : {}),
          confirmed: true,
        },
      };
    }),
  };
}

export interface ShortlistDecisionUpdate {
  applicationId: string;
  decision: ShortlistDecision;
  comment: string;
}

export function applySubmitShortlistDecisions(
  db: MockDatabase,
  shortlistToken: string,
  updates: ShortlistDecisionUpdate[],
  clientName: string,
): MockDatabase {
  const now = new Date().toISOString();
  const updateMap = new Map(updates.map((u) => [u.applicationId, u]));

  const shortlists = db.shortlists.map((sl) => {
    if (sl.token !== shortlistToken) return sl;
    return {
      ...sl,
      items: sl.items.map((item) => {
        const next = updateMap.get(item.applicationId);
        if (!next) return item;
        return {
          ...item,
          decision: next.decision,
          comment: next.comment.trim(),
          decidedAt: next.decision === "pending" ? undefined : now,
        };
      }),
    };
  });

  const applications = db.applications.map((app) => {
    const next = updateMap.get(app.id);
    if (!next || next.decision === "pending") return app;

    const verdict =
      next.decision === "accepted" ? "ACCEPTED" : "REJECTED";
    const commentText = next.comment.trim()
      ? ` — "${next.comment.trim()}"`
      : "";

    // Move card automatically based on client decision (using shared stage rules)
    const desiredStage: Stage =
      next.decision === "accepted" ? "client_shortlisted" : "rejected";
    const shouldMove =
      app.stage !== desiredStage && canMoveStage(app.stage, desiredStage);

    return {
      ...app,
      ...(shouldMove
        ? {
            stage: desiredStage,
            stageEnteredAt: now,
            version: app.version + 1,
            history: [
              ...app.history,
              {
                id: `hist-${app.id}-${app.version + 1}`,
                applicationId: app.id,
                fromStage: app.stage,
                toStage: desiredStage,
                changedBy: `${clientName} (Client)`,
                at: now,
                note:
                  next.comment.trim() ||
                  (next.decision === "accepted"
                    ? "Accepted by client via shortlist link."
                    : "Rejected by client via shortlist link."),
              },
            ],
          }
        : {}),
      notes: [
        ...app.notes,
        {
          id: `note-client-${app.id}-${Date.now()}`,
          applicationId: app.id,
          body: `Client feedback (${clientName}): ${verdict}${commentText}`,
          authorId: "client-feedback",
          authorName: clientName,
          at: now,
        },
      ],
    };
  });

  return {
    ...db,
    shortlists,
    applications,
  };
}
