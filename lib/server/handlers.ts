/**
 * Stage B pure server-side request handlers.
 *
 * Kept inside `lib/server/` instead of `app/api/` while `DATA_SOURCE=mock`
 * so Stage A's Next.js static export (`output: "export"`) keeps building cleanly.
 * When switching to `DATA_SOURCE=supabase` (Node web service), mount each
 * handler directly inside thin `app/api/<route>/route.ts` wrappers.
 */
import {
  moveApplicationStageRemote,
  submitShortlistDecisionsRemote,
  type MoveStageRemoteInput,
  type SubmitDecisionRemoteInput,
} from "@/lib/data/supabase";
import {
  buildSafeResumeStoragePath,
  sanitizeFileName,
  validateConsentRecord,
  validateResumeUpload,
} from "@/lib/rules/privacy";
import { getStageMoveError } from "@/lib/rules/stages";
import {
  buildClientDecisionEmail,
  queueEmailPreviewOrSend,
} from "@/lib/services/email";

export { buildSafeResumeStoragePath, sanitizeFileName };

/**
 * Ensures redirect/board links embedded in emails cannot become phishing URLs
 * or protocol-relative redirects when coming from untrusted callers.
 */
export function sanitizeInternalPath(
  rawPath: string | undefined,
  fallback = "/dashboard",
): string {
  const trimmed = (rawPath ?? "").trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return fallback;
  }
  if (/[\r\n]/.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

export async function handleMoveStage(
  input: MoveStageRemoteInput,
): Promise<
  | { ok: true; status: 200; data: { id: string; stage: string; version: number } }
  | { ok: false; status: 400 | 409; error: string }
> {
  const ruleError = getStageMoveError(input.fromStage, input.toStage);
  if (ruleError) {
    return { ok: false, status: 400, error: ruleError };
  }

  try {
    const result = await moveApplicationStageRemote(input);
    if (!result.ok) {
      return { ok: false, status: 400, error: result.error };
    }
    return { ok: true, status: 200, data: result.data };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Stage move failed";
    const isConflict = message.toLowerCase().includes("conflict");
    return {
      ok: false,
      status: isConflict ? 409 : 400,
      error: message,
    };
  }
}

export function handleResumeUploadCheck(input: {
  agencyId: string;
  candidateId: string;
  fileName: string;
  mimeType?: string;
  sizeBytes: number;
  consentAccepted: boolean;
  consentVersion: string;
}):
  | { ok: true; status: 200; storagePath: string }
  | { ok: false; status: 400; error: string } {
  const consent = validateConsentRecord({
    accepted: input.consentAccepted,
    version: input.consentVersion,
  });
  if (!consent.ok) {
    return { ok: false, status: 400, error: consent.error };
  }

  const fileCheck = validateResumeUpload({
    fileName: input.fileName,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
  });
  if (!fileCheck.ok) {
    return { ok: false, status: 400, error: fileCheck.error };
  }

  if (!input.agencyId.trim() || !input.candidateId.trim()) {
    return {
      ok: false,
      status: 400,
      error: "Agency and candidate identifiers are required.",
    };
  }

  return {
    ok: true,
    status: 200,
    storagePath: buildSafeResumeStoragePath({
      agencyId: input.agencyId,
      candidateId: input.candidateId,
      fileName: input.fileName,
    }),
  };
}

export function resolveDecisionEmailEntries(
  rpcDecisions: {
    candidateName: string;
    decision: Exclude<SubmitDecisionRemoteInput["decision"], never> | "pending";
    comment?: string | null;
  }[],
  submittedDecisions: SubmitDecisionRemoteInput[],
): {
  candidateName: string;
  decision: Exclude<SubmitDecisionRemoteInput["decision"], never>;
  comment?: string;
}[] {
  const fromRpc = rpcDecisions
    .filter(
      (
        entry,
      ): entry is {
        candidateName: string;
        decision: Exclude<SubmitDecisionRemoteInput["decision"], never>;
        comment?: string | null;
      } => entry.decision === "accepted" || entry.decision === "rejected",
    )
    .map((entry) => ({
      candidateName: entry.candidateName?.trim() || "Candidate",
      decision: entry.decision,
      comment: entry.comment?.trim() || undefined,
    }));

  if (fromRpc.length > 0) {
    return fromRpc;
  }

  return submittedDecisions.map((d) => ({
    candidateName: "Candidate",
    decision: d.decision,
    comment: d.comment?.trim() || undefined,
  }));
}

export async function handleSubmitShortlistDecisions(input: {
  token: string;
  decisions: SubmitDecisionRemoteInput[];
  recruiterEmail: string;
  recruiterName: string;
  clientContactName: string;
  jobTitle: string;
  boardUrl: string;
}) {
  if (!input.token.trim()) {
    return { ok: false as const, status: 400 as const, error: "Invalid shortlist token." };
  }

  const validDecisions = input.decisions.filter(
    (d) => d.decision === "accepted" || d.decision === "rejected",
  );
  if (validDecisions.length === 0) {
    return {
      ok: false as const,
      status: 400 as const,
      error: "Provide at least one Accept or Reject decision.",
    };
  }

  const rpcResult = await submitShortlistDecisionsRemote(
    input.token,
    validDecisions,
  );

  const email = buildClientDecisionEmail({
    to: input.recruiterEmail,
    recruiterName: input.recruiterName,
    clientContactName: input.clientContactName,
    jobTitle: input.jobTitle,
    boardUrl: sanitizeInternalPath(input.boardUrl, "/dashboard"),
    decisions: resolveDecisionEmailEntries(rpcResult.decisions, validDecisions),
  });

  const emailResult = await queueEmailPreviewOrSend(email);
  return {
    ok: true as const,
    status: 200 as const,
    data: rpcResult,
    emailMode: emailResult.mode,
  };
}

export interface InterviewValidationInput {
  applicationId: string;
  scheduledAt: string;
  durationMinutes: number;
  mode: string;
  meetingUrl?: string;
  interviewerName?: string;
}

export function validateInterviewSchedule(
  input: InterviewValidationInput,
):
  | {
      ok: true;
      data: {
        applicationId: string;
        scheduledAt: string;
        durationMinutes: number;
        mode: "video" | "phone" | "onsite";
        meetingUrl: string;
        interviewerName: string;
      };
    }
  | { ok: false; status: 400; error: string } {
  const applicationId = input.applicationId.trim();
  if (!applicationId) {
    return { ok: false, status: 400, error: "applicationId is required." };
  }

  const parsedDate = new Date(input.scheduledAt);
  if (Number.isNaN(parsedDate.getTime())) {
    return {
      ok: false,
      status: 400,
      error: "scheduledAt must be a valid ISO date/time.",
    };
  }

  const duration = Math.round(Number(input.durationMinutes));
  if (!Number.isFinite(duration) || duration < 15 || duration > 240) {
    return {
      ok: false,
      status: 400,
      error: "durationMinutes must be between 15 and 240.",
    };
  }

  const mode = input.mode.trim().toLowerCase();
  if (mode !== "video" && mode !== "phone" && mode !== "onsite") {
    return {
      ok: false,
      status: 400,
      error: "mode must be video, phone, or onsite.",
    };
  }

  const meetingUrl = (input.meetingUrl ?? "").trim();
  if (meetingUrl && !/^https?:\/\//i.test(meetingUrl)) {
    return {
      ok: false,
      status: 400,
      error: "meetingUrl must start with http:// or https://.",
    };
  }

  return {
    ok: true,
    data: {
      applicationId,
      scheduledAt: parsedDate.toISOString(),
      durationMinutes: duration,
      mode,
      meetingUrl,
      interviewerName: (input.interviewerName ?? "").trim(),
    },
  };
}
