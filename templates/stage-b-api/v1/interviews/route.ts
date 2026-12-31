import { NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/data/supabase/env";
import { getRecruiterByAuthToken } from "@/lib/data/supabase/auth";
import {
  enqueueOutboxEventLive,
  scheduleInterviewLive,
} from "@/lib/data/supabase/live-db";
import { logEvent } from "@/lib/services/logger";
import { validateInterviewSchedule } from "@/lib/server/handlers";
import {
  apiError,
  apiJson,
  extractBearerToken,
  parseJsonObject,
} from "@/lib/server/http";

const VALID_STATUSES = new Set(["scheduled", "completed", "cancelled"]);

export async function GET(req: NextRequest) {
  const accessToken = extractBearerToken(req.headers.get("authorization"));
  if (!accessToken) {
    return apiError(
      "Authorization bearer token required.",
      "UNAUTHORIZED",
      401,
    );
  }

  const cfg = getSupabaseConfig();
  if (!cfg.ok) {
    return apiError(
      `Supabase config missing: ${cfg.missing.join(", ")}`,
      "CONFIG_ERROR",
      500,
    );
  }

  const recruiter = await getRecruiterByAuthToken(accessToken);
  if (!recruiter) {
    return apiError(
      "Recruiter account required to list interviews.",
      "FORBIDDEN",
      403,
    );
  }

  const sp = req.nextUrl.searchParams;
  const applicationId = sp.get("applicationId")?.trim();
  const status = sp.get("status")?.trim();
  const rawLimit = Number(sp.get("limit") ?? 50);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.round(rawLimit), 1), 100)
    : 50;

  if (status && !VALID_STATUSES.has(status)) {
    return apiError(
      "status must be scheduled, completed, or cancelled.",
      "VALIDATION_ERROR",
      400,
    );
  }

  const query = new URLSearchParams({
    order: "scheduled_at.desc",
    limit: String(limit),
  });
  query.set("agency_id", `eq.${recruiter.agencyId}`);
  if (applicationId) query.set("application_id", `eq.${applicationId}`);
  if (status) query.set("status", `eq.${status}`);

  const response = await fetch(
    `${cfg.config.url}/rest/v1/interviews?${query.toString()}`,
    {
      headers: {
        apikey: cfg.config.anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    },
  );

  if (!response.ok) {
    const errText = await response.text();
    return apiError(
      `Could not list interviews (${response.status}): ${errText}`,
      "DB_ERROR",
      502,
    );
  }

  const items = (await response.json()) as Record<string, unknown>[];
  return apiJson({ items }, 200);
}

export async function POST(req: NextRequest) {
  const accessToken = extractBearerToken(req.headers.get("authorization"));
  if (!accessToken) {
    return apiError(
      "Authorization bearer token required.",
      "UNAUTHORIZED",
      401,
    );
  }

  const parsed = await parseJsonObject(req);
  if (!parsed.ok) {
    return apiError(parsed.error, "INVALID_JSON", 400);
  }

  const body = parsed.data;
  const check = validateInterviewSchedule({
    applicationId: String(body.applicationId ?? ""),
    scheduledAt: String(body.scheduledAt ?? ""),
    durationMinutes: Number(body.durationMinutes ?? 45),
    mode: String(body.mode ?? "video"),
    meetingUrl:
      typeof body.meetingUrl === "string" ? body.meetingUrl : undefined,
    interviewerName:
      typeof body.interviewerName === "string"
        ? body.interviewerName
        : undefined,
  });

  if (!check.ok) {
    return apiError(check.error, "VALIDATION_ERROR", check.status);
  }

  const cfg = getSupabaseConfig();
  if (!cfg.ok) {
    return apiError(
      `Supabase config missing: ${cfg.missing.join(", ")}`,
      "CONFIG_ERROR",
      500,
    );
  }

  const recruiter = await getRecruiterByAuthToken(accessToken);
  if (!recruiter) {
    return apiError(
      "Recruiter account required to schedule interviews.",
      "FORBIDDEN",
      403,
    );
  }

  const response = await fetch(`${cfg.config.url}/rest/v1/interviews`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=representation",
      apikey: cfg.config.anonKey,
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      agency_id: recruiter.agencyId,
      application_id: check.data.applicationId,
      scheduled_at: check.data.scheduledAt,
      duration_minutes: check.data.durationMinutes,
      mode: check.data.mode,
      meeting_url: check.data.meetingUrl,
      interviewer_name: check.data.interviewerName,
      created_by: recruiter.id,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    return apiError(
      `Could not schedule interview (${response.status}): ${errText}`,
      "DB_ERROR",
      400,
    );
  }

  const rows = (await response.json()) as Record<string, unknown>[];
  const createdId =
    typeof rows[0]?.id === "string" ? rows[0].id : undefined;
  const idempotencyKey = createdId
    ? `interview.scheduled:${createdId}`
    : `interview.scheduled:${check.data.applicationId}:${check.data.scheduledAt}:${Date.now()}`;

  // Best-effort sync of applications.interview_at and transactional outbox event
  const sideEffects = await Promise.allSettled([
    scheduleInterviewLive(
      accessToken,
      check.data.applicationId,
      check.data.scheduledAt,
    ),
    enqueueOutboxEventLive(accessToken, {
      agencyId: recruiter.agencyId,
      eventType: "interview.scheduled",
      aggregateType: "application",
      aggregateId: check.data.applicationId,
      idempotencyKey,
      payload: {
        scheduledAt: check.data.scheduledAt,
        mode: check.data.mode,
        durationMinutes: check.data.durationMinutes,
        hasMeetingUrl: Boolean(check.data.meetingUrl),
      },
    }),
  ]);

  if (sideEffects[0].status === "rejected") {
    logEvent("warn", "interview.sync_application_failed", {
      applicationId: check.data.applicationId,
      error: String(sideEffects[0].reason),
    });
  }
  if (sideEffects[1].status === "rejected") {
    logEvent("warn", "interview.enqueue_outbox_failed", {
      applicationId: check.data.applicationId,
      error: String(sideEffects[1].reason),
    });
  }

  return apiJson(rows[0] ?? check.data, 201);
}
