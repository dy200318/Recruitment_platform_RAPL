import { NextRequest } from "next/server";
import { createSignedResumeUrlRemote } from "@/lib/data/supabase";
import { handleResumeUploadCheck } from "@/lib/server/handlers";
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
  const check = handleResumeUploadCheck({
    agencyId: String(body.agencyId ?? ""),
    candidateId: String(body.candidateId ?? ""),
    fileName: String(body.fileName ?? ""),
    mimeType: typeof body.mimeType === "string" ? body.mimeType : undefined,
    sizeBytes: Number(body.sizeBytes),
    consentAccepted: Boolean(body.consentAccepted),
    consentVersion: String(body.consentVersion ?? ""),
  });

  if (!check.ok) {
    return apiError(check.error, "VALIDATION_ERROR", check.status);
  }

  const mode = String(body.mode ?? "upload_path");
  if (mode === "signed_read_url") {
    const requestedPath = String(body.storagePath ?? check.storagePath).trim();
    const expectedPrefix = `${check.storagePath.split("/").slice(0, 2).join("/")}/`;
    if (
      !requestedPath.startsWith(expectedPrefix) ||
      requestedPath.includes("..") ||
      requestedPath.includes("\\")
    ) {
      return apiError("Invalid storage path.", "VALIDATION_ERROR", 400);
    }
    const storagePath = requestedPath;
    try {
      const signedUrl = await createSignedResumeUrlRemote(
        storagePath,
        accessToken,
        300,
      );
      return apiJson({ storagePath, signedUrl }, 200);
    } catch (err) {
      return apiError(
        err instanceof Error
          ? err.message
          : "Failed to generate signed URL.",
        "STORAGE_ERROR",
        502,
      );
    }
  }

  return apiJson({ storagePath: check.storagePath }, 200);
}
