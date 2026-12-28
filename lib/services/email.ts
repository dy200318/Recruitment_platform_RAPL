import type { ShortlistDecision } from "@/lib/types";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface ShortlistInviteInput {
  to: string;
  clientContactName: string;
  jobTitle: string;
  candidateCount: number;
  shortlistUrl: string;
  expiresLabel: string;
}

export interface ClientDecisionEmailInput {
  to: string;
  recruiterName: string;
  clientContactName: string;
  jobTitle: string;
  boardUrl: string;
  decisions: {
    candidateName: string;
    decision: Exclude<ShortlistDecision, "pending">;
    comment?: string;
  }[];
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Builds the client shortlist email payload.
 * Never includes private candidate contact details, expected pay, or internal notes.
 */
export function buildShortlistInviteEmail(
  input: ShortlistInviteInput,
): EmailMessage {
  const subject = `Shortlist ready for review: ${input.jobTitle} (${input.candidateCount} candidates)`;
  const text = [
    `Hi ${input.clientContactName},`,
    "",
    `We have shared ${input.candidateCount} shortlisted candidate profile(s) for "${input.jobTitle}".`,
    `Review and submit your Accept / Reject feedback here (no login required):`,
    input.shortlistUrl,
    "",
    `This link expires on ${input.expiresLabel}.`,
    "",
    "— Right Advisors",
  ].join("\n");

  const html = `<p>Hi ${escapeHtml(input.clientContactName)},</p>
<p>We have shared <strong>${input.candidateCount}</strong> shortlisted candidate profile(s) for <strong>${escapeHtml(input.jobTitle)}</strong>.</p>
<p><a href="${escapeHtml(input.shortlistUrl)}">Review shortlist &amp; submit feedback</a> (no login required).</p>
<p>This link expires on ${escapeHtml(input.expiresLabel)}.</p>
<p>— Right Advisors</p>`;

  return { to: input.to.trim(), subject, text, html };
}

/**
 * Builds the recruiter alert email payload sent whenever a client submits shortlist decisions.
 */
export function buildClientDecisionEmail(
  input: ClientDecisionEmailInput,
): EmailMessage {
  const accepted = input.decisions.filter((d) => d.decision === "accepted").length;
  const rejected = input.decisions.filter((d) => d.decision === "rejected").length;
  const subject = `Client feedback: ${input.jobTitle} (${accepted} accepted, ${rejected} rejected)`;

  const lines = input.decisions.map((d) => {
    const comment = d.comment?.trim() ? ` — "${d.comment.trim()}"` : "";
    return `- ${d.candidateName}: ${d.decision.toUpperCase()}${comment}`;
  });

  const text = [
    `Hi ${input.recruiterName},`,
    "",
    `${input.clientContactName} submitted feedback for "${input.jobTitle}":`,
    ...lines,
    "",
    `Open the pipeline board: ${input.boardUrl}`,
    "",
    "— Right Advisors",
  ].join("\n");

  const listItems = input.decisions
    .map((d) => {
      const comment = d.comment?.trim()
        ? ` — <em>&ldquo;${escapeHtml(d.comment.trim())}&rdquo;</em>`
        : "";
      return `<li><strong>${escapeHtml(d.candidateName)}</strong>: ${escapeHtml(d.decision.toUpperCase())}${comment}</li>`;
    })
    .join("");

  const html = `<p>Hi ${escapeHtml(input.recruiterName)},</p>
<p><strong>${escapeHtml(input.clientContactName)}</strong> submitted feedback for <strong>${escapeHtml(input.jobTitle)}</strong>:</p>
<ul>${listItems}</ul>
<p><a href="${escapeHtml(input.boardUrl)}">Open pipeline board</a></p>
<p>— Right Advisors</p>`;

  return { to: input.to.trim(), subject, text, html };
}

export function isSmtpConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return Boolean(
    env.SMTP_HOST?.trim() && env.SMTP_FROM?.trim(),
  );
}

/**
 * Preview-safe dispatch stub for Stage B.
 * Returns `mode: "preview"` when SMTP env vars are blank so local/CI flows never fail.
 * Swap transport implementation to nodemailer/Resend once SMTP credentials are set.
 */
export async function queueEmailPreviewOrSend(
  message: EmailMessage,
  env: Record<string, string | undefined> = process.env,
): Promise<{ ok: true; mode: "preview" | "configured"; message: EmailMessage }> {
  if (!isSmtpConfigured(env)) {
    return { ok: true, mode: "preview", message };
  }
  return { ok: true, mode: "configured", message };
}
