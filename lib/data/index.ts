/**
 * Single data-layer boundary for the whole app.
 * Stage A reads from mock JSON + in-memory state (`DATA_SOURCE=mock`).
 * Stage B swaps these functions to Supabase queries (`DATA_SOURCE=supabase`)
 * without changing page components.
 */
import type { DashboardSummary, Job, PipelineData } from "@/lib/types";
import {
  computeDashboardSummary,
  computePipelineData,
  initMockDatabase,
} from "./mock";

export const DATA_SOURCE =
  process.env.NEXT_PUBLIC_DATA_SOURCE ?? process.env.DATA_SOURCE ?? "mock";

const staticMockDb = initMockDatabase();

export function getJobs(): Job[] {
  return staticMockDb.jobs;
}

export function getJobIds(): string[] {
  return staticMockDb.jobs.map((j) => j.id);
}

export function getCandidateIds(): string[] {
  return staticMockDb.candidates.map((c) => c.id);
}

export function getShortlistTokens(): string[] {
  return staticMockDb.shortlists.map((s) => s.token);
}

export function getDashboardSummary(): DashboardSummary {
  return computeDashboardSummary(staticMockDb);
}

export function getPipeline(jobId: string): PipelineData | null {
  return computePipelineData(staticMockDb, jobId);
}
