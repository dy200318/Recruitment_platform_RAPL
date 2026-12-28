import type { Stage } from "@/lib/types";

export const ALL_STAGES: readonly Stage[] = [
  "sourced",
  "screened",
  "submitted",
  "client_shortlisted",
  "interview",
  "offer",
  "joined",
  "rejected",
  "withdrawn",
] as const;

export const ACTIVE_STAGES: readonly Stage[] = [
  "sourced",
  "screened",
  "submitted",
  "client_shortlisted",
  "interview",
  "offer",
] as const;

export const TERMINAL_STAGES: readonly Stage[] = [
  "joined",
  "rejected",
  "withdrawn",
] as const;

/**
 * Only Screened or Submitted candidates may be included in a client review
 * shortlist link. Selected Screened candidates are auto-moved to Submitted
 * when the link is created.
 */
export const SHORTLIST_ELIGIBLE_STAGES: readonly Stage[] = [
  "screened",
  "submitted",
] as const;

export function canIncludeInShortlist(stage: Stage): boolean {
  return (SHORTLIST_ELIGIBLE_STAGES as readonly Stage[]).includes(stage);
}

export interface StageMeta {
  id: Stage;
  label: string;
  shortLabel: string;
  color: string;
  barClass: string;
  badgeClass: string;
  columnTint: string;
  description: string;
}

export const STAGE_META: Record<Stage, StageMeta> = {
  sourced: {
    id: "sourced",
    label: "Sourced",
    shortLabel: "Sourced",
    color: "#64748b",
    barClass: "bg-slate-400",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    columnTint: "bg-slate-50/80",
    description: "Profile added or imported; screening pending",
  },
  screened: {
    id: "screened",
    label: "Screened",
    shortLabel: "Screened",
    color: "#0284c7",
    barClass: "bg-sky-500",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
    columnTint: "bg-sky-50/40",
    description: "Recruiter checked eligibility, CTC, and notice period",
  },
  submitted: {
    id: "submitted",
    label: "Submitted",
    shortLabel: "Submitted",
    color: "#4f46e5",
    barClass: "bg-indigo-500",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    columnTint: "bg-indigo-50/40",
    description: "Shared with client for review",
  },
  client_shortlisted: {
    id: "client_shortlisted",
    label: "Client shortlisted",
    shortLabel: "Shortlisted",
    color: "#7c3aed",
    barClass: "bg-violet-500",
    badgeClass: "bg-violet-50 text-violet-700 border-violet-200",
    columnTint: "bg-violet-50/40",
    description: "Approved by client or on an active shortlist link",
  },
  interview: {
    id: "interview",
    label: "Interview",
    shortLabel: "Interview",
    color: "#d97706",
    barClass: "bg-amber-500",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    columnTint: "bg-amber-50/40",
    description: "Interview round scheduled or in progress",
  },
  offer: {
    id: "offer",
    label: "Offer",
    shortLabel: "Offer",
    color: "#0f766e",
    barClass: "bg-teal-500",
    badgeClass: "bg-teal-50 text-teal-800 border-teal-200",
    columnTint: "bg-teal-50/40",
    description: "Offer rolled out; awaiting acceptance/joining",
  },
  joined: {
    id: "joined",
    label: "Joined",
    shortLabel: "Joined",
    color: "#15803d",
    barClass: "bg-emerald-600",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    columnTint: "bg-emerald-50/40",
    description: "Candidate successfully joined (final)",
  },
  rejected: {
    id: "rejected",
    label: "Rejected",
    shortLabel: "Rejected",
    color: "#be123c",
    barClass: "bg-rose-500",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    columnTint: "bg-rose-50/35",
    description: "Not selected by recruiter or client",
  },
  withdrawn: {
    id: "withdrawn",
    label: "Withdrawn",
    shortLabel: "Withdrawn",
    color: "#78716c",
    barClass: "bg-stone-400",
    badgeClass: "bg-stone-100 text-stone-700 border-stone-200",
    columnTint: "bg-stone-50/70",
    description: "Candidate opted out of the process",
  },
};

/**
 * Shared transition rules used by BOTH the UI (drag-drop feedback)
 * and Stage B API route handlers (server-side enforcement).
 *
 * Rules:
 * - Standard forward flow is one step at a time:
 *   sourced -> screened -> submitted -> client_shortlisted -> interview -> offer -> joined
 * - Stepping back one stage is allowed before an offer (sourced..interview) to fix mistakes.
 * - Once an Offer is rolled out, it cannot move back to Interview (only Joined, Rejected, or Withdrawn).
 * - Any active stage can move to rejected or withdrawn.
 * - Joined is final (terminal) and cannot be moved back.
 * - Rejected or withdrawn candidates can only be reopened to sourced or screened.
 */
export const ALLOWED_TRANSITIONS: Record<Stage, readonly Stage[]> = {
  sourced: ["screened", "rejected", "withdrawn"],
  screened: ["sourced", "submitted", "rejected", "withdrawn"],
  submitted: ["screened", "client_shortlisted", "rejected", "withdrawn"],
  client_shortlisted: ["submitted", "interview", "rejected", "withdrawn"],
  interview: ["client_shortlisted", "offer", "rejected", "withdrawn"],
  offer: ["joined", "rejected", "withdrawn"],
  joined: [],
  rejected: ["sourced", "screened"],
  withdrawn: ["sourced", "screened"],
};

export function isStage(value: string): value is Stage {
  return (ALL_STAGES as readonly string[]).includes(value);
}

export function isActiveStage(stage: Stage): boolean {
  return (ACTIVE_STAGES as readonly Stage[]).includes(stage);
}

export function canMoveStage(from: Stage, to: Stage): boolean {
  if (from === to) return true;
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function getAllowedTargets(from: Stage): readonly Stage[] {
  return ALLOWED_TRANSITIONS[from];
}

export function getStageMoveError(from: Stage, to: Stage): string | null {
  if (from === to) return null;
  if (canMoveStage(from, to)) return null;

  const fromLabel = STAGE_META[from].label;
  const toLabel = STAGE_META[to].label;

  if (from === "joined") {
    return `Cannot move from "${fromLabel}" to "${toLabel}". Joined is a final stage.`;
  }

  if (from === "rejected" || from === "withdrawn") {
    return `Cannot jump directly from "${fromLabel}" to "${toLabel}". Reopen to Sourced or Screened first.`;
  }

  const allowedLabels = ALLOWED_TRANSITIONS[from]
    .map((s) => STAGE_META[s].label)
    .join(", ");

  return `Move blocked: "${fromLabel}" cannot jump directly to "${toLabel}". Allowed next stages: ${allowedLabels}.`;
}
