/**
 * Server-only transactional outbox processor for `public.outbox_events`.
 *
 * Claims pending events optimistically, dispatches internal operational email
 * alerts (preview-safe when Resend/SMTP is unset), retries transient failures,
 * and moves exhausted rows to `dead_letter` (retriable from /admin).
 */
import { timingSafeEqual } from "node:crypto";
import { getSupabaseConfig } from "@/lib/data/supabase/env";
import {
  queueEmailPreviewOrSend,
  resolveAppUrl,
  type EmailMessage,
} from "@/lib/services/email";
import { redactString } from "@/lib/services/logger";

export interface OutboxQueueRow {
  id: string;
  agency_id: string;
  event_type: string;
  aggregate_type: string;
  aggregate_id: string;
  payload: Record<string, unknown>;
  status: "pending" | "processing" | "completed" | "dead_letter";
  attempts: number;
  max_attempts: number;
}

export interface ProcessOutboxResult {
  scanned: number;
  claimed: number;
  completed: number;
  retried: number;
  deadLettered: number;
  failed: number;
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
 * Constant-time comparison against the server-only OUTBOX_PROCESSOR_SECRET.
 */
export function verifyOutboxSecret(
  provided: string | null | undefined,
  expected: string | null | undefined,
): boolean {
  const a = Buffer.from(provided?.trim() ?? "", "utf8");
  const b = Buffer.from(expected?.trim() ?? "", "utf8");
  if (a.length === 0 || b.length === 0 || a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

/**
 * Builds an operational email alert for an outbox event (IDs/metadata only — no PII).
 */
export function buildOutboxAlertEmail(
  event: OutboxQueueRow,
  recipientEmail: string,
  appBaseUrl?: string,
): EmailMessage {
  const adminUrl = resolveAppUrl("/admin", appBaseUrl);
  const safeType = event.event_type.trim() || "system.event";
  const safeAgg = `${event.aggregate_type}:${event.aggregate_id}`;
  const subject = `[Right Advisors] Outbox event: ${safeType}`;
  const text = [
    `Event: ${safeType}`,
    `Aggregate: ${safeAgg}`,
    `Event ID: ${event.id}`,
    `Attempt: ${event.attempts + 1}/${event.max_attempts}`,
    "",
    `Inspect governance & outbox queue: ${adminUrl}`,
  ].join("\n");

  const html = `<p><strong>Event:</strong> <code>${escapeHtml(safeType)}</code></p>
<p><strong>Aggregate:</strong> ${escapeHtml(safeAgg)}</p>
<p><strong>Event ID:</strong> <code>${escapeHtml(event.id)}</code></p>
<p><strong>Attempt:</strong> ${event.attempts + 1}/${event.max_attempts}</p>
<p><a href="${escapeHtml(adminUrl)}">Open Admin &amp; Outbox Queue</a></p>`;

  return {
    to: recipientEmail.trim(),
    subject,
    text,
    html,
  };
}

export async function processOutboxEvents(options: {
  limit?: number;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
} = {}): Promise<ProcessOutboxResult> {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const limit = Math.min(Math.max(Math.round(options.limit ?? 20), 1), 50);

  const cfg = getSupabaseConfig(env);
  if (!cfg.ok) {
    throw new Error(`Supabase config missing: ${cfg.missing.join(", ")}`);
  }
  const serviceKey = cfg.config.serviceRoleKey;
  if (!serviceKey) {
    throw new Error("SERVICE_ROLE_KEY is required to process outbox events.");
  }

  const headers = {
    "Content-Type": "application/json",
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
  };

  const listRes = await fetchImpl(
    `${cfg.config.url}/rest/v1/outbox_events?status=eq.pending&order=created_at.asc&limit=${limit}&select=id,agency_id,event_type,aggregate_type,aggregate_id,payload,status,attempts,max_attempts`,
    { headers, cache: "no-store" },
  );
  if (!listRes.ok) {
    const body = await listRes.text();
    throw new Error(`Could not fetch pending outbox events (${listRes.status}): ${body}`);
  }

  const rows = (await listRes.json()) as OutboxQueueRow[];
  const result: ProcessOutboxResult = {
    scanned: rows.length,
    claimed: 0,
    completed: 0,
    retried: 0,
    deadLettered: 0,
    failed: 0,
  };

  const alertEmail = env.SHORTLIST_ALERT_EMAIL?.trim() ?? "";
  const appBaseUrl = env.APP_BASE_URL;

  for (const row of rows) {
    const nextAttempts = (row.attempts ?? 0) + 1;

    // Optimistic claim so concurrent cron runs never double-process the same row.
    const claimRes = await fetchImpl(
      `${cfg.config.url}/rest/v1/outbox_events?id=eq.${encodeURIComponent(row.id)}&status=eq.pending`,
      {
        method: "PATCH",
        headers: { ...headers, Prefer: "return=representation" },
        body: JSON.stringify({
          status: "processing",
          attempts: nextAttempts,
        }),
      },
    );
    if (!claimRes.ok) {
      result.failed += 1;
      continue;
    }
    const claimedRows = (await claimRes.json()) as OutboxQueueRow[];
    if (claimedRows.length === 0) {
      continue; // Claimed by another worker.
    }
    result.claimed += 1;

    try {
      if (alertEmail) {
        const emailMsg = buildOutboxAlertEmail(row, alertEmail, appBaseUrl);
        const dispatch = await queueEmailPreviewOrSend(
          emailMsg,
          env,
          fetchImpl,
        );
        if (!dispatch.ok) {
          throw new Error(dispatch.error ?? "Email dispatch failed.");
        }
      }

      const doneRes = await fetchImpl(
        `${cfg.config.url}/rest/v1/outbox_events?id=eq.${encodeURIComponent(row.id)}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            status: "completed",
            last_error: null,
            processed_at: new Date().toISOString(),
          }),
        },
      );
      if (!doneRes.ok) {
        throw new Error(`Failed to mark completed (${doneRes.status}).`);
      }
      result.completed += 1;
    } catch (err) {
      const safeErr = redactString(
        err instanceof Error ? err.message : String(err),
      ).slice(0, 500);
      const exhausted = nextAttempts >= Math.max(1, row.max_attempts ?? 5);
      const nextStatus = exhausted ? "dead_letter" : "pending";

      await fetchImpl(
        `${cfg.config.url}/rest/v1/outbox_events?id=eq.${encodeURIComponent(row.id)}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            status: nextStatus,
            last_error: safeErr,
            ...(exhausted ? { processed_at: new Date().toISOString() } : {}),
          }),
        },
      ).catch(() => {});

      result.failed += 1;
      if (exhausted) {
        result.deadLettered += 1;
      } else {
        result.retried += 1;
      }
    }
  }

  return result;
}
