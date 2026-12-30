import { NextRequest, NextResponse } from "next/server";
import { createSignedResumeUrlRemote } from "@/lib/data/supabase";
import { handleResumeUploadCheck } from "@/lib/server/handlers";

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization") ?? "";
  const accessToken = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!accessToken) {
    return NextResponse.json(
      { error: "Authorization bearer token required." },
      { status: 401 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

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
    return NextResponse.json({ error: check.error }, { status: check.status });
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
      return NextResponse.json({ error: "Invalid storage path." }, { status: 400 });
    }
    const storagePath = requestedPath;
    const signedUrl = await createSignedResumeUrlRemote(storagePath, accessToken, 300);
    return NextResponse.json({ storagePath, signedUrl }, { status: 200 });
  }

  return NextResponse.json({ storagePath: check.storagePath }, { status: 200 });
}
