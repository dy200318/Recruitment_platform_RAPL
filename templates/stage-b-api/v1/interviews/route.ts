import { NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/data/supabase/env";
import { getRecruiterByAuthToken } from "@/lib/data/supabase/auth";
import { validateInterviewSchedule } from "@/lib/server/handlers";
import {
  apiError,
  apiJson,
  extractBearerToken,
  parseJsonObject,
} from "@/lib/server/http";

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
  return apiJson(rows[0] ?? check.data, 201);
}
