/**
 * Pure predictive autocomplete ranking for candidate search boxes.
 */
import type { Application, Candidate, Job, Stage } from "@/lib/types";

export interface CandidateSuggestion {
  id: string;
  fullName: string;
  currentRole: string;
  city: string;
  stage?: Stage;
  jobTitle?: string;
  matchedSkill?: string;
  score: number;
}

export interface PredictiveSearchResult {
  candidates: CandidateSuggestion[];
  skills: string[];
  cities: string[];
  totalMatches: number;
}

export function buildCandidateSuggestions(
  rawQuery: string,
  candidates: Candidate[],
  applications: Application[],
  jobs: Job[],
  limit = 6,
): PredictiveSearchResult {
  const needle = rawQuery.trim().toLowerCase();
  if (!needle) {
    return { candidates: [], skills: [], cities: [], totalMatches: 0 };
  }

  const jobById = new Map(jobs.map((j) => [j.id, j]));
  const appByCandidateId = new Map<string, Application>();
  for (const app of applications) {
    if (!appByCandidateId.has(app.candidateId)) {
      appByCandidateId.set(app.candidateId, app);
    }
  }

  const skillSet = new Set<string>();
  const citySet = new Set<string>();
  const scored: CandidateSuggestion[] = [];

  for (const cand of candidates) {
    const app = appByCandidateId.get(cand.id);
    const job = app ? jobById.get(app.jobId) : undefined;

    const lowerName = cand.fullName.toLowerCase();
    const lowerRole = cand.currentRole.toLowerCase();
    const lowerCity = cand.city.toLowerCase();
    const lowerJob = (job?.title ?? "").toLowerCase();
    const matchedSkill = cand.skills.find((s) =>
      s.toLowerCase().includes(needle),
    );

    let score = 0;
    if (lowerName === needle) {
      score = 100;
    } else if (lowerName.startsWith(needle)) {
      score = 80;
    } else if (lowerName.includes(needle)) {
      score = 60;
    } else if (lowerRole.startsWith(needle)) {
      score = 50;
    } else if (lowerRole.includes(needle) || matchedSkill) {
      score = 40;
    } else if (lowerCity.includes(needle) || lowerJob.includes(needle)) {
      score = 20;
    }

    if (score > 0) {
      scored.push({
        id: cand.id,
        fullName: cand.fullName,
        currentRole: cand.currentRole,
        city: cand.city,
        stage: app?.stage,
        jobTitle: job?.title,
        matchedSkill,
        score,
      });
    }

    for (const skill of cand.skills) {
      if (skill.toLowerCase().includes(needle)) {
        skillSet.add(skill);
      }
    }
    if (cand.city && lowerCity.includes(needle)) {
      citySet.add(cand.city);
    }
  }

  scored.sort(
    (a, b) => b.score - a.score || a.fullName.localeCompare(b.fullName),
  );

  return {
    candidates: scored.slice(0, Math.max(1, limit)),
    skills: Array.from(skillSet).slice(0, 3),
    cities: Array.from(citySet).slice(0, 2),
    totalMatches: scored.length,
  };
}
