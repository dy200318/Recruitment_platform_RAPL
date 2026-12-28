export interface SupabaseConfig {
  url: string;
  anonKey: string;
  serviceRoleKey?: string;
}

/**
 * Validates Supabase environment variables only when Stage B is enabled.
 * Never throws during Stage A (`DATA_SOURCE=mock`).
 *
 * NOTE: Next.js only inlines `process.env.NEXT_PUBLIC_*` into client bundles
 * when referenced directly as static member expressions (not via an aliased
 * `env` parameter object).
 */
export function getSupabaseConfig(
  env?: Record<string, string | undefined>,
): { ok: true; config: SupabaseConfig } | { ok: false; missing: string[] } {
  const url = (
    env
      ? (env.NEXT_PUBLIC_SUPABASE_URL ?? env.SUPABASE_URL ?? "")
      : (process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "")
  ).trim();
  const anonKey = (
    env
      ? (env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? env.SUPABASE_ANON_KEY ?? "")
      : (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
          process.env.SUPABASE_ANON_KEY ??
          "")
  ).trim();
  const serviceRoleKey =
    (env ? env.SERVICE_ROLE_KEY : process.env.SERVICE_ROLE_KEY)?.trim() ||
    undefined;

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
