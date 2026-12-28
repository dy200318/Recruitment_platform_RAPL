import { NextRequest, NextResponse } from "next/server";
import { handleMoveStage } from "@/lib/server/handlers";
import { isStage } from "@/lib/rules/stages";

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

  const applicationId = String(body.applicationId ?? "").trim();
  const fromStage = String(body.fromStage ?? "").trim();
  const toStage = String(body.toStage ?? "").trim();
  const expectedVersion = Number(body.expectedVersion);
  const note = typeof body.note === "string" ? body.note : undefined;

  if (!applicationId || !isStage(fromStage) || !isStage(toStage) || !Number.isInteger(expectedVersion)) {
    return NextResponse.json(
      { error: "applicationId, valid fromStage/toStage, and integer expectedVersion are required." },
      { status: 400 },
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
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(result.data, { status: 200 });
}
