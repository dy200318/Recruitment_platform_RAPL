import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/data/supabase/auth";
import { applyToOpenJobRpcLive } from "@/lib/data/supabase/live-db";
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

  const user = await getAuthenticatedUser(accessToken);
  if (!user) {
    return apiError("Invalid or expired session.", "UNAUTHORIZED", 401);
  }

  try {
    const application = await applyToOpenJobRpcLive(
      accessToken,
      jobSlug,
      resumeId,
    );
    return apiJson(
      {
        application,
        ...(idempotencyKey ? { idempotencyKey } : {}),
      },
      201,
    );
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Could not submit application.";
    const lower = msg.toLowerCase();

    if (lower.includes("23505") || lower.includes("duplicate")) {
      return apiError(
        "Candidate has already applied to this job.",
        "DUPLICATE_APPLICATION",
        409,
      );
    }
    if (lower.includes("all openings") && lower.includes("filled")) {
      return apiError(
        "All openings for this job have already been filled.",
        "JOB_FILLED",
        409,
      );
    }
    if (lower.includes("complete your candidate profile")) {
      return apiError(
        "Complete your candidate profile before applying.",
        "CANDIDATE_NOT_FOUND",
        404,
      );
    }
    if (lower.includes("open job not found") || lower.includes("already closed")) {
      return apiError("Open job not found or already closed.", "NOT_FOUND", 404);
    }
    if (lower.includes("invalid resume reference")) {
      return apiError("Invalid resume reference.", "VALIDATION_ERROR", 400);
    }
    return apiError(msg, "DB_ERROR", 400);
  }
}
