import { NextRequest } from "next/server";
import { listOpenJobsRemote } from "@/lib/data/supabase";
import { apiError, apiJson } from "@/lib/server/http";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const rawLimit = Number(sp.get("limit") ?? 25);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.round(rawLimit), 1), 100)
    : 25;

  try {
    const items = await listOpenJobsRemote({
      query: sp.get("q") ?? undefined,
      location: sp.get("location") ?? undefined,
      category: sp.get("category") ?? undefined,
      limit,
    });
    return apiJson({ items, nextCursor: null }, 200);
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : "Failed to load open jobs.",
      "DB_ERROR",
      502,
    );
  }
}
