import { NextRequest } from "next/server";
import { listOpenJobsRemote } from "@/lib/data/supabase";
import { apiCachedJson, apiError } from "@/lib/server/http";
import {
  buildPublicJobsListCacheKey,
  getOrLoadPublicJobResponse,
  PUBLIC_JOBS_LIST_TTL_MS,
} from "@/lib/server/public-jobs-cache";

const LIST_CACHE_CONTROL =
  "public, max-age=15, s-maxage=30, stale-while-revalidate=60";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const rawLimit = Number(sp.get("limit") ?? 25);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.round(rawLimit), 1), 100)
    : 25;

  const query = sp.get("q") ?? undefined;
  const location = sp.get("location") ?? undefined;
  const category = sp.get("category") ?? undefined;
  const cacheKey = buildPublicJobsListCacheKey({
    query,
    location,
    category,
    limit,
  });

  try {
    const result = await getOrLoadPublicJobResponse(cacheKey, async () => {
      const items = await listOpenJobsRemote({
        query,
        location,
        category,
        limit,
      });
      return {
        status: 200,
        body: { items, nextCursor: null },
        ttlMs: PUBLIC_JOBS_LIST_TTL_MS,
      };
    });
    return apiCachedJson(result.body, result.status, {
      cacheControl: LIST_CACHE_CONTROL,
      cacheStatus: result.cacheStatus,
    });
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : "Failed to load open jobs.",
      "DB_ERROR",
      502,
    );
  }
}
