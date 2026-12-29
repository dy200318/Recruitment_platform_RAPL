import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/data/supabase/auth";
import { getSupabaseConfig } from "@/lib/data/supabase/env";
import {
  apiError,
  apiJson,
  extractBearerToken,
  extractIdempotencyKey,
  parseJsonObject,
} from "@/lib/server/http";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const accessToken = extractBearerToken(req.headers.get("authorization"));
  if (!accessToken) {
    return apiError(
      "Authorization bearer token required.",
      "UNAUTHORIZED",
      401,
    );
  }

  const { id } = await context.params;
  const jobSlug = id.trim();
  if (!jobSlug) {
    return apiError("Job id is required.", "VALIDATION_ERROR", 400);
  }

  const idempotencyKey = extractIdempotencyKey(
    req.headers.get("idempotency-key"),
  );

  const parsed = await parseJsonObject(req);
  const resumeId =
    parsed.ok && typeof parsed.data.resumeId === "string"
      ? parsed.data.resumeId.trim() || undefined
      : undefined;

  const cfg = getSupabaseConfig();
  if (!cfg.ok) {
    return apiError(
      `Supabase config missing: ${cfg.missing.join(", ")}`,
      "CONFIG_ERROR",
      500,
    );
  }

  const user = await getAuthenticatedUser(accessToken);
  if (!user) {
    return apiError("Invalid or expired session.", "UNAUTHORIZED", 401);
  }

  const headers = {
    "Content-Type": "application/json",
    apikey: cfg.config.anonKey,
    Authorization: `Bearer ${accessToken}`,
  };

  // Resolve candidate owned by authenticated user
  const candRes = await fetch(
    `${cfg.config.url}/rest/v1/candidates?auth_user_id=eq.${encodeURIComponent(user.id)}&select=id,agency_id,full_name&limit=1`,
    { headers, cache: "no-store" },
  );
  if (!candRes.ok) {
    return apiError("Could not resolve candidate profile.", "DB_ERROR", 502);
  }
  const candRows = (await candRes.json()) as {
    id: string;
    agency_id: string;
    full_name: string;
  }[];
  const candidate = candRows[0];
  if (!candidate) {
    return apiError(
      "Complete your candidate profile before applying.",
      "CANDIDATE_NOT_FOUND",
      404,
    );
  }

  // Resolve target open job within tenant
  const jobRes = await fetch(
    `${cfg.config.url}/rest/v1/jobs?slug=eq.${encodeURIComponent(jobSlug)}&status=eq.open&select=id,agency_id&limit=1`,
    { headers, cache: "no-store" },
  );
  if (!jobRes.ok) {
    return apiError("Could not look up job.", "DB_ERROR", 502);
  }
  const jobRows = (await jobRes.json()) as { id: string; agency_id: string }[];
  const job = jobRows[0];
  if (!job) {
    return apiError("Open job not found.", "NOT_FOUND", 404);
  }

  const appRes = await fetch(`${cfg.config.url}/rest/v1/applications`, {
    method: "POST",
    headers: { ...headers, Prefer: "return=representation" },
    body: JSON.stringify({
      agency_id: job.agency_id,
      job_id: job.id,
      candidate_id: candidate.id,
      stage: "sourced",
      ...(resumeId ? { resume_id: resumeId } : {}),
    }),
  });

  if (appRes.status === 409) {
    return apiError(
      "Candidate has already applied to this job.",
      "DUPLICATE_APPLICATION",
      409,
    );
  }
  if (!appRes.ok) {
    const errText = await appRes.text();
    if (errText.includes("23505")) {
      return apiError(
        "Candidate has already applied to this job.",
        "DUPLICATE_APPLICATION",
        409,
      );
    }
    return apiError(
      `Application failed (${appRes.status}): ${errText}`,
      "DB_ERROR",
      400,
    );
  }

  const createdRows = (await appRes.json()) as Record<string, unknown>[];
  return apiJson(
    {
      application: createdRows[0] ?? null,
      ...(idempotencyKey ? { idempotencyKey } : {}),
    },
    201,
  );
}
