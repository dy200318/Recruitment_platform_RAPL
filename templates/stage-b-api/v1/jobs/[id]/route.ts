import { NextRequest } from "next/server";
import { getOpenJobBySlugRemote } from "@/lib/data/supabase";
import { apiError, apiJson } from "@/lib/server/http";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const slug = id.trim();
  if (!slug) {
    return apiError("Job id is required.", "VALIDATION_ERROR", 400);
  }

  try {
    const match = await getOpenJobBySlugRemote(slug);
    if (!match) {
      return apiError("Open job not found.", "NOT_FOUND", 404);
    }
    return apiJson(match, 200);
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : "Failed to load job details.",
      "DB_ERROR",
      502,
    );
  }
}
