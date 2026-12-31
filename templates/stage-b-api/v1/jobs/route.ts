import { NextRequest } from "next/server";
import { listOpenJobsRemote } from "@/lib/data/supabase";
import { apiCachedJson, apiError } from "@/lib/server/http";
import {
  buildPublicJobsListCacheKey,
  getCachedPublicJobResponse,
  PUBLIC_JOBS_LIST_TTL_MS,
  setCachedPublicJobResponse,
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

  const cached = getCachedPublicJobResponse(cacheKey);
  if (cached) {
    return apiCachedJson(cached.body, cached.status, {
      cacheControl: LIST_CACHE_CONTROL,
      cacheStatus: "HIT",
    });
  }

  try {
    const items = await listOpenJobsRemote({
      query,
      location,
      category,
      limit,
    });
    const payload = { items, nextCursor: null };
    setCachedPublicJobResponse(cacheKey, 200, payload, PUBLIC_JOBS_LIST_TTL_MS);
    return apiCachedJson(payload, 200, {
      cacheControl: LIST_CACHE_CONTROL,
      cacheStatus: "MISS",
    });
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : "Failed to load open jobs.",
      "DB_ERROR",
      502,
    );
  }
}
