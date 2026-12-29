import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/data/supabase/auth";
import { getSupabaseConfig } from "@/lib/data/supabase/env";
import {
  apiError,
  apiJson,
  extractBearerToken,
  parseJsonObject,
  whitelistCandidateMePatch,
} from "@/lib/server/http";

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

  const user = await getAuthenticatedUser(accessToken);
  if (!user) {
    return apiError("Invalid or expired session.", "UNAUTHORIZED", 401);
  }

  const res = await fetch(
    `${cfg.config.url}/rest/v1/candidates?auth_user_id=eq.${encodeURIComponent(user.id)}&select=id,full_name,email,phone,city,current_title,exp_months,notice_days,expected_ctc,skills&limit=1`,
    {
      headers: {
        apikey: cfg.config.anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    },
  );
  if (!res.ok) {
    return apiError("Failed to fetch candidate profile.", "DB_ERROR", 502);
  }

  const rows = (await res.json()) as Record<string, unknown>[];
  if (!rows[0]) {
    return apiError("Candidate profile not found.", "NOT_FOUND", 404);
  }
  return apiJson(rows[0], 200);
}

export async function PATCH(req: NextRequest) {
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

  const patch = whitelistCandidateMePatch(parsed.data);
  if (Object.keys(patch).length === 0) {
    return apiError(
      "No valid profile fields provided.",
      "VALIDATION_ERROR",
      400,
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

  const user = await getAuthenticatedUser(accessToken);
  if (!user) {
    return apiError("Invalid or expired session.", "UNAUTHORIZED", 401);
  }

  const res = await fetch(
    `${cfg.config.url}/rest/v1/candidates?auth_user_id=eq.${encodeURIComponent(user.id)}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=representation",
        apikey: cfg.config.anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(patch),
    },
  );

  if (!res.ok) {
    const errText = await res.text();
    return apiError(
      `Profile update failed (${res.status}): ${errText}`,
      "DB_ERROR",
      400,
    );
  }

  const rows = (await res.json()) as Record<string, unknown>[];
  if (!rows[0]) {
    return apiError("Candidate profile not found.", "NOT_FOUND", 404);
  }
  return apiJson(rows[0], 200);
}
