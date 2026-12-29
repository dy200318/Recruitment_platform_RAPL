/**
 * Shared HTTP helpers for Stage B /api/v1 Next.js Route Handlers.
 * Standardizes bearer auth parsing, JSON validation, and `{ error, code }`
 * error envelopes per Blueprint p. 11 and docs/openapi.yaml.
 */
import type { SubmitDecisionRemoteInput } from "@/lib/data/supabase";
import type { ShortlistDecision } from "@/lib/types";

export interface ApiErrorBody {
  error: string;
  code: string;
}

export function extractBearerToken(
  authorizationHeader: string | null | undefined,
): string | null {
  if (!authorizationHeader) return null;
  const match = authorizationHeader.trim().match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim() ?? "";
  return token.length > 0 ? token : null;
}

export function apiJson(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function apiError(error: string, code: string, status: number): Response {
  const body: ApiErrorBody = { error, code };
  return apiJson(body, status);
}

export function mapStageMoveStatusToCode(status: 400 | 409): string {
  return status === 409 ? "VERSION_CONFLICT" : "RULE_VIOLATION";
}

export async function parseJsonObject(
  req: Request,
): Promise<
  { ok: true; data: Record<string, unknown> } | { ok: false; error: string }
> {
  try {
    const raw: unknown = await req.json();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { ok: false, error: "JSON body must be an object." };
    }
    return { ok: true, data: raw as Record<string, unknown> };
  } catch {
    return { ok: false, error: "Invalid JSON body." };
  }
}

export function parseShortlistDecisions(
  raw: unknown,
): SubmitDecisionRemoteInput[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry): SubmitDecisionRemoteInput | null => {
      if (!entry || typeof entry !== "object") return null;
      const item = entry as Record<string, unknown>;
      const applicationId = String(item.applicationId ?? "").trim();
      const decision = String(item.decision ?? "") as ShortlistDecision;
      if (
        !applicationId ||
        (decision !== "accepted" && decision !== "rejected")
      ) {
        return null;
      }
      return {
        applicationId,
        decision,
        comment: typeof item.comment === "string" ? item.comment : undefined,
      };
    })
    .filter((item): item is SubmitDecisionRemoteInput => item !== null);
}
