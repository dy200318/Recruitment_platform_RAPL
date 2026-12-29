import { NextRequest } from "next/server";
import { handleSubmitShortlistDecisions } from "@/lib/server/handlers";
import {
  apiError,
  apiJson,
  parseJsonObject,
  parseShortlistDecisions,
} from "@/lib/server/http";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  const { token: rawToken } = await context.params;
  const token = rawToken.trim();
  if (!token) {
    return apiError("Invalid shortlist token.", "VALIDATION_ERROR", 400);
  }

  const parsed = await parseJsonObject(req);
  if (!parsed.ok) {
    return apiError(parsed.error, "INVALID_JSON", 400);
  }

  const body = parsed.data;
  const decisions = parseShortlistDecisions(body.decisions);

  try {
    const result = await handleSubmitShortlistDecisions({
      token,
      decisions,
      recruiterEmail: String(body.recruiterEmail ?? ""),
      recruiterName: String(body.recruiterName ?? "Recruiter"),
      clientContactName: String(body.clientContactName ?? "Client reviewer"),
      jobTitle: String(body.jobTitle ?? "Shortlist"),
      boardUrl: String(body.boardUrl ?? "/dashboard"),
    });

    if (!result.ok) {
      return apiError(result.error, "VALIDATION_ERROR", result.status);
    }

    return apiJson({ ...result.data, emailMode: result.emailMode }, 200);
  } catch (err) {
    return apiError(
      err instanceof Error
        ? err.message
        : "Shortlist decision submission failed.",
      "SHORTLIST_ERROR",
      400,
    );
  }
}
