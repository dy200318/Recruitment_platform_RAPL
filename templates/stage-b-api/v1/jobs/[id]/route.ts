import { NextRequest } from "next/server";
import { getOpenJobBySlugRemote } from "@/lib/data/supabase";
import { apiCachedJson, apiError } from "@/lib/server/http";
import {
  buildPublicJobDetailCacheKey,
  getCachedPublicJobResponse,
  PUBLIC_JOBS_LIST_TTL_MS,
  PUBLIC_JOBS_NOT_FOUND_TTL_MS,
  setCachedPublicJobResponse,
} from "@/lib/server/public-jobs-cache";

const DETAIL_CACHE_CONTROL =
  "public, max-age=15, s-maxage=30, stale-while-revalidate=60";
const NOT_FOUND_CACHE_CONTROL = "public, max-age=5, s-maxage=10";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const slug = id.trim();
  if (!slug) {
    return apiError("Job id is required.", "VALIDATION_ERROR", 400);
  }

  const cacheKey = buildPublicJobDetailCacheKey(slug);
  const cached = getCachedPublicJobResponse(cacheKey);
  if (cached) {
    return apiCachedJson(cached.body, cached.status, {
      cacheControl:
        cached.status === 404 ? NOT_FOUND_CACHE_CONTROL : DETAIL_CACHE_CONTROL,
      cacheStatus: "HIT",
    });
  }

  try {
    const match = await getOpenJobBySlugRemote(slug);
    if (!match) {
      const notFoundBody = { error: "Open job not found.", code: "NOT_FOUND" };
      setCachedPublicJobResponse(
        cacheKey,
        404,
        notFoundBody,
        PUBLIC_JOBS_NOT_FOUND_TTL_MS,
      );
      return apiCachedJson(notFoundBody, 404, {
        cacheControl: NOT_FOUND_CACHE_CONTROL,
        cacheStatus: "MISS",
      });
    }
    setCachedPublicJobResponse(cacheKey, 200, match, PUBLIC_JOBS_LIST_TTL_MS);
    return apiCachedJson(match, 200, {
      cacheControl: DETAIL_CACHE_CONTROL,
      cacheStatus: "MISS",
    });
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : "Failed to load job details.",
      "DB_ERROR",
      502,
    );
  }
}
