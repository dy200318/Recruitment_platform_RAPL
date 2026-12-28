export interface SupabaseConfig {
  url: string;
  anonKey: string;
  serviceRoleKey?: string;
}

/**
 * Validates Supabase environment variables only when Stage B is enabled.
 * Never throws during Stage A (`DATA_SOURCE=mock`).
 */
export function getSupabaseConfig(
  env: Record<string, string | undefined> = process.env,
): { ok: true; config: SupabaseConfig } | { ok: false; missing: string[] } {
  const url = (env.NEXT_PUBLIC_SUPABASE_URL ?? env.SUPABASE_URL ?? "").trim();
  const anonKey = (
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    env.SUPABASE_ANON_KEY ??
    ""
  ).trim();
  const serviceRoleKey = env.SERVICE_ROLE_KEY?.trim() || undefined;

  const missing: string[] = [];
  if (!url) missing.push("SUPABASE_URL");
  if (!anonKey) missing.push("SUPABASE_ANON_KEY");

  if (missing.length > 0) {
    return { ok: false, missing };
  }

  return {
    ok: true,
    config: {
      url: url.replace(/\/+$/, ""),
      anonKey,
      serviceRoleKey,
    },
  };
}
