import { NextRequest, NextResponse } from "next/server";
import { handleSubmitShortlistDecisions } from "@/lib/server/handlers";
import { resolveAppUrl } from "@/lib/services/email";
import type { ShortlistDecision } from "@/lib/types";

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const token = String(body.token ?? "").trim();
  const rawDecisions = Array.isArray(body.decisions) ? body.decisions : [];

  const decisions = rawDecisions
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const item = entry as Record<string, unknown>;
      const applicationId = String(item.applicationId ?? "").trim();
      const decision = String(item.decision ?? "") as ShortlistDecision;
      if (!applicationId || (decision !== "accepted" && decision !== "rejected")) {
        return null;
      }
      return {
        applicationId,
        decision,
        comment: typeof item.comment === "string" ? item.comment : undefined,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const result = await handleSubmitShortlistDecisions({
    token,
    decisions,
    // Never accept arbitrary recipient/link targets from an unauthenticated caller.
    recruiterEmail: process.env.SHORTLIST_ALERT_EMAIL?.trim() ?? "",
    recruiterName: "Recruiter",
    clientContactName: String(body.clientContactName ?? "Client reviewer").slice(0, 120),
    jobTitle: String(body.jobTitle ?? "Shortlist").slice(0, 160),
    boardUrl: resolveAppUrl("/dashboard"),
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(
    { ...result.data, emailMode: result.emailMode },
    { status: 200 },
  );
}
