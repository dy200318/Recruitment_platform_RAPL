import { NextRequest } from "next/server";
import { getOpenJobBySlugRemote } from "@/lib/data/supabase";
import { apiCachedJson, apiError } from "@/lib/server/http";
import {
  buildPublicJobDetailCacheKey,
  getOrLoadPublicJobResponse,
  PUBLIC_JOBS_LIST_TTL_MS,
  PUBLIC_JOBS_NOT_FOUND_TTL_MS,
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

  try {
    const result = await getOrLoadPublicJobResponse(cacheKey, async () => {
      const match = await getOpenJobBySlugRemote(slug);
      if (!match) {
        return {
          status: 404,
          body: { error: "Open job not found.", code: "NOT_FOUND" },
          ttlMs: PUBLIC_JOBS_NOT_FOUND_TTL_MS,
        };
      }
      return {
        status: 200,
        body: match,
        ttlMs: PUBLIC_JOBS_LIST_TTL_MS,
      };
    });
    return apiCachedJson(result.body, result.status, {
      cacheControl:
        result.status === 404 ? NOT_FOUND_CACHE_CONTROL : DETAIL_CACHE_CONTROL,
      cacheStatus: result.cacheStatus,
    });
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : "Failed to load job details.",
      "DB_ERROR",
      502,
    );
  }
}
