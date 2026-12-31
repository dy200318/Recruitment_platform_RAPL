import { escapeCsvCell } from "@/lib/rules/csv";
import { STAGE_META } from "@/lib/rules/stages";
import type { Application, Client, Job, Recruiter, Stage } from "@/lib/types";

export const FUNNEL_STAGES: readonly Stage[] = [
  "sourced",
  "screened",
  "submitted",
  "client_shortlisted",
  "interview",
  "offer",
  "joined",
] as const;

export interface FunnelStageMetric {
  stage: Stage;
  label: string;
  currentCount: number;
  reachedCount: number;
  shareOfTotalPct: number;
  stepConversionPct: number | null;
}

export interface FunnelMetricsSummary {
  totalApplications: number;
  activePipelineCount: number;
  rejectedCount: number;
  withdrawnCount: number;
  interviewsCount: number;
  offersCount: number;
  joinedCount: number;
  offerToJoinPct: number;
  stages: FunnelStageMetric[];
}

export interface StageDwellMetric {
  stage: Stage;
  label: string;
  count: number;
  avgDays: number;
}

export interface RecruiterMetricRow {
  recruiterId: string;
  fullName: string;
  initials: string;
  role: Recruiter["role"];
  totalJobs: number;
  openJobs: number;
  totalOpenings: number;
  activePipeline: number;
  interviews: number;
  joined: number;
  fillRatePct: number;
}

export interface JobFillProgressRow {
  jobId: string;
  title: string;
  clientName: string;
  status: Job["status"];
  openings: number;
  joined: number;
  remaining: number;
  activeCandidates: number;
  exitedCandidates: number;
  fillPct: number;
}

function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 100);
}

/**
 * Computes current stage distribution and cumulative reach across the 7 active
 * hiring funnel stages (counting history entries when available).
 */
export function computeFunnelMetrics(
  applications: Application[],
): FunnelMetricsSummary {
  const totalApplications = applications.length;
  const rejectedCount = applications.filter((a) => a.stage === "rejected").length;
  const withdrawnCount = applications.filter((a) => a.stage === "withdrawn").length;
  const activePipelineCount = applications.filter(
    (a) => a.stage !== "rejected" && a.stage !== "withdrawn" && a.stage !== "joined",
  ).length;

  const reachedSets = new Map<Stage, number>();
  for (const s of FUNNEL_STAGES) reachedSets.set(s, 0);

  for (const app of applications) {
    const visited = new Set<Stage>([app.stage]);
    for (const h of app.history ?? []) {
      visited.add(h.toStage);
    }
    const currentIdx = FUNNEL_STAGES.indexOf(app.stage);
    if (currentIdx >= 0) {
      for (let i = 0; i <= currentIdx; i += 1) {
        visited.add(FUNNEL_STAGES[i]);
      }
    }
    for (const s of FUNNEL_STAGES) {
      if (visited.has(s)) {
        reachedSets.set(s, (reachedSets.get(s) ?? 0) + 1);
      }
    }
  }

  let prevReached: number | null = null;
  const stages: FunnelStageMetric[] = FUNNEL_STAGES.map((stage) => {
    const currentCount = applications.filter((a) => a.stage === stage).length;
    const reachedCount = reachedSets.get(stage) ?? 0;
    const stepConversionPct =
      prevReached === null ? null : pct(reachedCount, prevReached);
    prevReached = reachedCount;

    return {
      stage,
      label: STAGE_META[stage].label,
      currentCount,
      reachedCount,
      shareOfTotalPct: pct(currentCount, totalApplications),
      stepConversionPct,
    };
  });

  const offersReached = reachedSets.get("offer") ?? 0;
  const joinedCount = applications.filter((a) => a.stage === "joined").length;
  const interviewsCount = applications.filter(
    (a) =>
      a.stage === "interview" ||
      (Boolean(a.interviewAt) &&
        a.stage !== "rejected" &&
        a.stage !== "withdrawn" &&
        a.stage !== "joined"),
  ).length;

  return {
    totalApplications,
    activePipelineCount,
    rejectedCount,
    withdrawnCount,
    interviewsCount,
    offersCount: offersReached,
    joinedCount,
    offerToJoinPct: pct(joinedCount, offersReached),
    stages,
  };
}

/**
 * Computes average days spent in the current stage for each active funnel stage.
 */
export function computeAverageDaysInStage(
  applications: Application[],
  nowIso: string = new Date().toISOString(),
): StageDwellMetric[] {
  const nowMs = new Date(nowIso).getTime();
  return FUNNEL_STAGES.filter((s) => s !== "joined").map((stage) => {
    const matching = applications.filter((a) => a.stage === stage);
    if (matching.length === 0) {
      return { stage, label: STAGE_META[stage].label, count: 0, avgDays: 0 };
    }
    const sumDays = matching.reduce((acc, app) => {
      const enteredMs = new Date(app.stageEnteredAt).getTime();
      if (!Number.isFinite(enteredMs) || !Number.isFinite(nowMs)) return acc;
      return acc + Math.max(0, (nowMs - enteredMs) / 86_400_000);
    }, 0);
    return {
      stage,
      label: STAGE_META[stage].label,
      count: matching.length,
      avgDays: Math.round((sumDays / matching.length) * 10) / 10,
    };
  });
}

export function computeRecruiterMetrics(
  jobs: Job[],
  recruiters: Recruiter[],
  applications: Application[],
): RecruiterMetricRow[] {
  return recruiters
    .map((rec) => {
      const ownedJobs = jobs.filter((j) => j.assignedRecruiterId === rec.id);
      const ownedJobIds = new Set(ownedJobs.map((j) => j.id));
      const ownedApps = applications.filter((a) => ownedJobIds.has(a.jobId));
      const totalOpenings = ownedJobs.reduce((sum, j) => sum + j.openings, 0);
      const joined = ownedApps.filter((a) => a.stage === "joined").length;
      const activePipeline = ownedApps.filter(
        (a) => a.stage !== "joined" && a.stage !== "rejected" && a.stage !== "withdrawn",
      ).length;
      const interviews = ownedApps.filter(
        (a) =>
          a.stage === "interview" ||
          (Boolean(a.interviewAt) &&
            a.stage !== "rejected" &&
            a.stage !== "withdrawn" &&
            a.stage !== "joined"),
      ).length;

      return {
        recruiterId: rec.id,
        fullName: rec.fullName,
        initials: rec.initials,
        role: rec.role,
        totalJobs: ownedJobs.length,
        openJobs: ownedJobs.filter((j) => j.status === "open").length,
        totalOpenings,
        activePipeline,
        interviews,
        joined,
        fillRatePct: Math.min(100, pct(joined, totalOpenings)),
      };
    })
    .sort((a, b) => b.joined - a.joined || b.activePipeline - a.activePipeline);
}

export function computeJobFillProgress(
  jobs: Job[],
  clients: Client[],
  applications: Application[],
): JobFillProgressRow[] {
  const clientNameById = new Map(clients.map((c) => [c.id, c.name]));
  return jobs
    .map((job) => {
      const jobApps = applications.filter((a) => a.jobId === job.id);
      const joined = jobApps.filter((a) => a.stage === "joined").length;
      const exitedCandidates = jobApps.filter(
        (a) => a.stage === "rejected" || a.stage === "withdrawn",
      ).length;
      const activeCandidates = jobApps.length - joined - exitedCandidates;
      return {
        jobId: job.id,
        title: job.title,
        clientName: clientNameById.get(job.clientId) ?? "Hiring Partner",
        status: job.status,
        openings: job.openings,
        joined,
        remaining: Math.max(0, job.openings - joined),
        activeCandidates,
        exitedCandidates,
        fillPct: Math.min(100, pct(joined, job.openings)),
      };
    })
    .sort((a, b) => b.fillPct - a.fillPct || b.activeCandidates - a.activeCandidates);
}

export function buildAnalyticsCsv(rows: JobFillProgressRow[]): string {
  const headers = [
    "Mandate Title",
    "Client",
    "Status",
    "Openings",
    "Joined",
    "Remaining",
    "Active Candidates",
    "Rejected / Withdrawn",
    "Fill Rate (%)",
  ];
  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.title,
        r.clientName,
        r.status,
        r.openings,
        r.joined,
        r.remaining,
        r.activeCandidates,
        r.exitedCandidates,
        r.fillPct,
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }
  return lines.join("\r\n");
}
