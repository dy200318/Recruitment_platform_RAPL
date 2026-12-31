import { NextRequest } from "next/server";
import { isStage } from "@/lib/rules/stages";
import { handleMoveStage } from "@/lib/server/handlers";
import {
  apiError,
  apiJson,
  extractBearerToken,
  mapStageMoveStatusToCode,
  parseJsonObject,
} from "@/lib/server/http";
import { invalidatePublicJobsCache } from "@/lib/server/public-jobs-cache";

export async function PATCH(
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
  const applicationId = id.trim();
  const parsed = await parseJsonObject(req);
  if (!parsed.ok) {
    return apiError(parsed.error, "INVALID_JSON", 400);
  }

  const body = parsed.data;
  const fromStage = String(body.fromStage ?? "").trim();
  const toStage = String(body.toStage ?? "").trim();
  const expectedVersion = Number(body.expectedVersion);
  const note = typeof body.note === "string" ? body.note : undefined;

  if (
    !applicationId ||
    !isStage(fromStage) ||
    !isStage(toStage) ||
    !Number.isInteger(expectedVersion) ||
    expectedVersion < 1
  ) {
    return apiError(
      "Valid application id, fromStage, toStage, and positive integer expectedVersion are required.",
      "VALIDATION_ERROR",
      400,
    );
  }

  const result = await handleMoveStage({
    accessToken,
    applicationId,
    fromStage,
    toStage,
    expectedVersion,
    note,
  });

  if (!result.ok) {
    return apiError(
      result.error,
      mapStageMoveStatusToCode(result.status),
      result.status,
    );
  }

  if (toStage === "joined" || fromStage === "joined") {
    invalidatePublicJobsCache();
  }

  return apiJson(result.data, 200);
}
