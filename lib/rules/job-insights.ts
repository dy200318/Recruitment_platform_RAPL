/**
 * Pure WorkIndia-inspired job health diagnostics, 3-bucket lead counters,
 * and pagination helpers shared by UI components and unit tests.
 */
import type { Application, Candidate, Job, Stage } from "@/lib/types";

const HOT_LEAD_STAGES = new Set<Stage>([
  "screened",
  "submitted",
  "client_shortlisted",
  "interview",
  "offer",
]);

export function getJoinedCount(
  jobId: string,
  applications: Application[],
): number {
  return applications.filter(
    (a) => a.jobId === jobId && a.stage === "joined",
  ).length;
}

export function getRemainingOpenings(
  job: Pick<Job, "id" | "openings">,
  applications: Application[],
): number {
  return Math.max(0, job.openings - getJoinedCount(job.id, applications));
}

export function isJobFilled(
  job: Pick<Job, "id" | "openings">,
  applications: Application[],
): boolean {
  return getJoinedCount(job.id, applications) >= job.openings;
}

export interface JobHealthDiagnostic {
  severity: "warning" | "error";
  headline: string;
  detail: string;
}

export interface JobHealthMetrics {
  responsesCount: number;
  hotLeadsCount: number;
  matchedDbCount: number;
  searchKeyword: string;
  diagnostic: JobHealthDiagnostic | null;
}

const GENERIC_TITLE_STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "senior",
  "junior",
  "lead",
  "staff",
  "dual",
  "registered",
  "heavy",
  "assistant",
  "associate",
  "certified",
  "chief",
  "general",
  "executive",
  "trainee",
  "intern",
  "full",
  "time",
  "remote",
  "india",
  "europe",
  "germany",
  "munich",
  "hamburg",
  "berlin",
  "nuremburge",
  "nuremberg",
  "bengaluru",
  "bangalore",
  "pune",
  "delhi",
  "mumbai",
  "kochi",
  "hyderabad",
  "chennai",
  "ahmedabad",
  "wroclaw",
  "ausbildung",
  "gnm",
]);

function tokenizeKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && !GENERIC_TITLE_STOPWORDS.has(tok));
}

export function pickPrimarySearchKeyword(
  title: string,
  category?: string,
): string {
  const fromTitle = tokenizeKeywords(title);
  if (fromTitle.length > 0) return fromTitle[0]!;
  if (category) {
    const fromCategory = tokenizeKeywords(category);
    if (fromCategory.length > 0) return fromCategory[0]!;
  }
  const fallback = title
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .find((tok) => tok.length >= 3);
  return fallback ?? "";
}

export function computeJobHealthMetrics(
  job: Job,
  applications: Application[],
  allCandidates: Candidate[],
): JobHealthMetrics {
  const jobApps = applications.filter((a) => a.jobId === job.id);
  const appliedCandidateIds = new Set(jobApps.map((a) => a.candidateId));
  const responsesCount = jobApps.length;
  const hotLeadsCount = jobApps.filter((a) =>
    HOT_LEAD_STAGES.has(a.stage),
  ).length;

  const keywords = Array.from(
    new Set([
      ...tokenizeKeywords(job.title),
      ...tokenizeKeywords(job.category),
      ...tokenizeKeywords(job.location),
    ]),
  );

  const matchedDbCount =
    keywords.length === 0
      ? 0
      : allCandidates.filter((cand) => {
          if (appliedCandidateIds.has(cand.id)) return false;
          const haystack = [
            cand.currentRole,
            cand.city,
            ...cand.skills,
          ]
            .join(" ")
            .toLowerCase();
          return keywords.some((kw) => haystack.includes(kw));
        }).length;

  let diagnostic: JobHealthDiagnostic | null = null;
  if (job.status === "closed") {
    diagnostic = {
      severity: "error",
      headline: "This job mandate is closed",
      detail:
        "Reopen this mandate only if hiring resumes; archived candidates stay available in Search Candidates.",
    };
  } else if (job.status === "on_hold") {
    diagnostic = {
      severity: "warning",
      headline: "This job is currently paused",
      detail:
        "New applications are slowed while on hold. Move back to open once client headcount is confirmed.",
    };
  } else if (responsesCount === 0) {
    diagnostic = {
      severity: "warning",
      headline: "This job received 0 responses yet",
      detail:
        matchedDbCount > 0
          ? `${matchedDbCount} matching candidate(s) are already in your database — click the Candidates bucket to reach out.`
          : "Try broadening the location/compensation band or sharing the /jobs link with candidates.",
    };
  }

  return {
    responsesCount,
    hotLeadsCount,
    matchedDbCount,
    searchKeyword: pickPrimarySearchKeyword(job.title, job.category),
    diagnostic,
  };
}

export function paginateItems<T>(
  items: T[],
  page: number,
  pageSize: number,
): { pageItems: T[]; page: number; totalPages: number } {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const totalPages = Math.max(1, Math.ceil(items.length / safeSize));
  const safePage = Math.min(Math.max(1, Math.floor(page)), totalPages);
  const start = (safePage - 1) * safeSize;
  return {
    pageItems: items.slice(start, start + safeSize),
    page: safePage,
    totalPages,
  };
}

export function getPaginationRange(
  current: number,
  totalPages: number,
): (number | "...")[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const tokens: (number | "...")[] = [1];
  if (current > 3) tokens.push("...");
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  for (let i = start; i <= end; i += 1) {
    tokens.push(i);
  }
  if (current < totalPages - 2) tokens.push("...");
  tokens.push(totalPages);
  return tokens;
}
