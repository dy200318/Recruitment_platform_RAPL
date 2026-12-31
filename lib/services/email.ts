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
 * Builds an absolute app URL from server-controlled APP_BASE_URL when valid,
 * falling back to a clean relative internal path (never accepts caller input).
 */
export function resolveAppUrl(
  internalPath: string,
  appBaseUrl: string | undefined = process.env.APP_BASE_URL,
): string {
  const safePath = internalPath.startsWith("/") ? internalPath : "/dashboard";
  const base = appBaseUrl?.trim().replace(/\/+$/, "") ?? "";
  if (base && /^https?:\/\//i.test(base)) {
    return `${base}${safePath}`;
  }
  return safePath;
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

export function isResendConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return Boolean(env.RESEND_API_KEY?.trim() && env.SMTP_FROM?.trim());
}

/**
 * Preview-safe email dispatch adapter for Stage B.
 * - Uses Resend HTTPS API when `RESEND_API_KEY` + `SMTP_FROM` are configured
 *   (zero extra npm dependencies, works on Node & Edge runtimes).
 * - Returns `mode: "configured"` when raw `SMTP_HOST` + `SMTP_FROM` are set
 *   (swap in nodemailer if deploying with direct TCP SMTP).
 * - Returns `mode: "preview"` when blank so local/CI tests never fail.
 */
export async function queueEmailPreviewOrSend(
  message: EmailMessage,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<{
  ok: boolean;
  mode: "sent" | "preview" | "configured" | "error";
  message: EmailMessage;
  providerId?: string;
  error?: string;
}> {
  if (!message.to.trim()) {
    return { ok: true, mode: "preview", message };
  }

  if (isResendConfigured(env)) {
    try {
      const response = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${env.RESEND_API_KEY!.trim()}`,
        },
        body: JSON.stringify({
          from: env.SMTP_FROM!.trim(),
          to: [message.to],
          subject: message.subject,
          text: message.text,
          html: message.html,
        }),
      });

      if (!response.ok) {
        const body = await response.text();
        return {
          ok: false,
          mode: "error",
          message,
          error: `Email send failed (${response.status}): ${body}`,
        };
      }

      const data = (await response.json()) as { id?: string };
      return { ok: true, mode: "sent", message, providerId: data.id };
    } catch (err) {
      return {
        ok: false,
        mode: "error",
        message,
        error: err instanceof Error ? err.message : "Email dispatch failed.",
      };
    }
  }

  if (!isSmtpConfigured(env)) {
    return { ok: true, mode: "preview", message };
  }
  return { ok: true, mode: "configured", message };
}
