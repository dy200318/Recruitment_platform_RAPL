import { describe, expect, it } from "vitest";
import {
  buildAnalyticsCsv,
  computeAverageDaysInStage,
  computeFunnelMetrics,
  computeJobFillProgress,
  computeRecruiterMetrics,
} from "@/lib/rules/analytics";
import type { Application, Client, Job, Recruiter } from "@/lib/types";

const SAMPLE_RECRUITERS: Recruiter[] = [
  { id: "rec-1", fullName: "Asha Nair", email: "asha@example.com", role: "lead", initials: "AN" },
  { id: "rec-2", fullName: "Rohan K", email: "rohan@example.com", role: "recruiter", initials: "RK" },
];

const SAMPLE_CLIENTS: Client[] = [
  { id: "cli-1", name: "Klinikum Nord", country: "DE", sector: "Health", contactName: "Dr. W", contactEmail: "w@example.com" },
];

const SAMPLE_JOBS: Job[] = [
  {
    id: "job-1",
    clientId: "cli-1",
    title: "ICU Nurse",
    category: "Nursing",
    location: "Hamburg",
    openings: 2,
    status: "open",
    assignedRecruiterId: "rec-1",
    createdAt: "2026-12-01T00:00:00Z",
    summary: "Nurse role",
    compensation: "€3,500",
  },
  {
    id: "job-2",
    clientId: "cli-1",
    title: "=Formula Job",
    category: "IT",
    location: "Berlin",
    openings: 1,
    status: "closed",
    assignedRecruiterId: "rec-2",
    createdAt: "2026-12-02T00:00:00Z",
    summary: "Closed role",
    compensation: "€5,000",
  },
];

function makeApp(overrides: Partial<Application>): Application {
  return {
    id: "app-x",
    jobId: "job-1",
    candidateId: "cand-x",
    stage: "sourced",
    stageEnteredAt: "2026-12-20T00:00:00Z",
    version: 1,
    history: [],
    notes: [],
    ...overrides,
  };
}

describe("Phase 17 — analytics rules", () => {
  it("handles empty application lists with zero-division safety", () => {
    const funnel = computeFunnelMetrics([]);
    expect(funnel.totalApplications).toBe(0);
    expect(funnel.offerToJoinPct).toBe(0);
    expect(funnel.stages.every((s) => s.reachedCount === 0 && s.shareOfTotalPct === 0)).toBe(true);
  });

  it("computes cumulative funnel reach, conversions, and exit counts", () => {
    const apps: Application[] = [
      makeApp({ id: "a1", stage: "joined", interviewAt: "2026-12-20T10:00:00Z" }),
      makeApp({ id: "a2", stage: "offer" }),
      makeApp({
        id: "a3",
        stage: "rejected",
        interviewAt: "2026-12-18T10:00:00Z",
        history: [
          {
            id: "h1",
            applicationId: "a3",
            fromStage: "sourced",
            toStage: "screened",
            changedBy: "Asha",
            at: "2026-12-21T00:00:00Z",
          },
        ],
      }),
      makeApp({ id: "a4", stage: "sourced" }),
    ];

    const funnel = computeFunnelMetrics(apps);
    expect(funnel.totalApplications).toBe(4);
    expect(funnel.activePipelineCount).toBe(2);
    expect(funnel.rejectedCount).toBe(1);
    expect(funnel.interviewsCount).toBe(0);
    expect(funnel.joinedCount).toBe(1);
    expect(funnel.offersCount).toBe(2);
    expect(funnel.offerToJoinPct).toBe(50);

    const screened = funnel.stages.find((s) => s.stage === "screened");
    expect(screened?.reachedCount).toBe(3); // a1, a2, a3
  });

  it("computes deterministic average dwell days per active stage", () => {
    const apps: Application[] = [
      makeApp({ id: "a1", stage: "screened", stageEnteredAt: "2026-12-21T00:00:00Z" }),
      makeApp({ id: "a2", stage: "screened", stageEnteredAt: "2026-12-29T00:00:00Z" }),
    ];
    const dwell = computeAverageDaysInStage(apps, "2026-12-31T00:00:00Z");
    const screened = dwell.find((d) => d.stage === "screened");
    expect(screened).toEqual({
      stage: "screened",
      label: "Screened",
      count: 2,
      avgDays: 6,
    });
  });

  it("computes recruiter metrics and caps job fill rate at 100%", () => {
    const apps: Application[] = [
      makeApp({ id: "a1", jobId: "job-1", stage: "joined" }),
      makeApp({ id: "a2", jobId: "job-1", stage: "interview", interviewAt: "2027-01-02T10:00:00Z" }),
      makeApp({ id: "a3", jobId: "job-2", stage: "joined" }),
      makeApp({ id: "a4", jobId: "job-2", stage: "joined" }), // over-fill capped at 100%
    ];

    const recruiters = computeRecruiterMetrics(SAMPLE_JOBS, SAMPLE_RECRUITERS, apps);
    expect(recruiters[0].recruiterId).toBe("rec-2");
    expect(recruiters[0].fillRatePct).toBe(100);
    expect(recruiters[1].recruiterId).toBe("rec-1");
    expect(recruiters[1].activePipeline).toBe(1);
    expect(recruiters[1].interviews).toBe(1);
    expect(recruiters[1].fillRatePct).toBe(50);

    const jobRows = computeJobFillProgress(SAMPLE_JOBS, SAMPLE_CLIENTS, apps);
    const overfilled = jobRows.find((r) => r.jobId === "job-2");
    expect(overfilled?.fillPct).toBe(100);
    expect(overfilled?.remaining).toBe(0);
  });

  it("neutralizes spreadsheet formulas in analytics CSV export", () => {
    const rows = computeJobFillProgress(SAMPLE_JOBS, SAMPLE_CLIENTS, []);
    const csv = buildAnalyticsCsv(rows);
    expect(csv).toContain("'=Formula Job");
    expect(csv).toContain("Mandate Title,Client,Status");
  });
});
