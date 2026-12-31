import { NextRequest } from "next/server";
import { getRecruiterByAuthToken } from "@/lib/data/supabase/auth";
import { fetchCandidatesPageLive } from "@/lib/data/supabase/live-db";
import { apiError, apiJson, extractBearerToken } from "@/lib/server/http";

export async function GET(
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
  const orgId = id.trim();
  if (!orgId) {
    return apiError("Organisation id is required.", "VALIDATION_ERROR", 400);
  }

  const recruiter = await getRecruiterByAuthToken(accessToken);
  if (!recruiter) {
    return apiError(
      "Recruiter account required to search candidates.",
      "FORBIDDEN",
      403,
    );
  }

  if (recruiter.agencyId !== orgId) {
    return apiError(
      "Cross-tenant candidate search is forbidden.",
      "FORBIDDEN",
      403,
    );
  }

  const sp = req.nextUrl.searchParams;
  const rawLimit = Number(sp.get("limit") ?? 25);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.round(rawLimit), 1), 100)
    : 25;
  const rawCursor = Number(sp.get("cursor") ?? 0);
  const offset = Number.isFinite(rawCursor) && rawCursor > 0
    ? Math.floor(rawCursor)
    : 0;
  const rawNotice = sp.get("maxNoticeDays");
  const parsedNotice = rawNotice !== null && rawNotice !== "" ? Number(rawNotice) : null;
  const maxNoticeDays =
    parsedNotice !== null && Number.isFinite(parsedNotice) && parsedNotice >= 0
      ? parsedNotice
      : null;

  try {
    const result = await fetchCandidatesPageLive(accessToken, {
      query: sp.get("q") ?? undefined,
      city: sp.get("city") ?? undefined,
      maxNoticeDays,
      limit,
      offset,
    });
    const nextOffset = offset + result.rows.length;
    const nextCursor = nextOffset < result.totalCount ? String(nextOffset) : null;
    return apiJson(
      {
        items: result.rows,
        totalCount: result.totalCount,
        nextCursor,
      },
      200,
    );
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : "Failed to search candidates.",
      "DB_ERROR",
      502,
    );
  }
}
