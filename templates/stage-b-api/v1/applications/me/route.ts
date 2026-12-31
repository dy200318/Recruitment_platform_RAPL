import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/data/supabase/auth";
import { fetchMyApplicationsLive } from "@/lib/data/supabase/live-db";
import { apiError, apiJson, extractBearerToken } from "@/lib/server/http";

export async function GET(req: NextRequest) {
  const accessToken = extractBearerToken(req.headers.get("authorization"));
  if (!accessToken) {
    return apiError(
      "Authorization bearer token required.",
      "UNAUTHORIZED",
      401,
    );
  }

  const user = await getAuthenticatedUser(accessToken);
  if (!user) {
    return apiError("Invalid or expired session.", "UNAUTHORIZED", 401);
  }

  try {
    const items = await fetchMyApplicationsLive(accessToken);
    return apiJson({ items }, 200);
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : "Failed to load applications.",
      "DB_ERROR",
      502,
    );
  }
}
