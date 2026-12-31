/**
 * Short-lived bounded in-process TTL cache for public open-job endpoints
 * (`/api/v1/jobs` and `/api/v1/jobs/[id]`).
 *
 * Cuts cross-region Render -> Supabase roundtrips during traffic bursts while
 * keeping anti-ghost-job staleness minimal (15s for open jobs, 5s for 404s,
 * never caching 5xx errors). Same-process mutations that fill/close a job call
 * `invalidatePublicJobsCache()` immediately.
 */

export const PUBLIC_JOBS_LIST_TTL_MS = 15_000;
export const PUBLIC_JOBS_NOT_FOUND_TTL_MS = 5_000;
const MAX_CACHE_ENTRIES = 64;

interface CacheEntry {
  status: number;
  body: unknown;
  expiresAt: number;
}

const CACHE_SLOT = "__ra_public_jobs_cache__";

function getStore(): Map<string, CacheEntry> {
  const g = globalThis as typeof globalThis & {
    [CACHE_SLOT]?: Map<string, CacheEntry>;
  };
  if (!g[CACHE_SLOT]) {
    g[CACHE_SLOT] = new Map<string, CacheEntry>();
  }
  return g[CACHE_SLOT];
}

export function buildPublicJobsListCacheKey(params: {
  query?: string;
  location?: string;
  category?: string;
  limit: number;
}): string {
  const q = (params.query ?? "").trim().toLowerCase();
  const loc = (params.location ?? "").trim().toLowerCase();
  const cat = (params.category ?? "").trim().toLowerCase();
  return `list:${params.limit}|${q}|${loc}|${cat}`;
}

export function buildPublicJobDetailCacheKey(slug: string): string {
  return `detail:${slug.trim().toLowerCase()}`;
}

export function getCachedPublicJobResponse(
  key: string,
  nowMs = Date.now(),
): { status: number; body: unknown } | null {
  const store = getStore();
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= nowMs) {
    store.delete(key);
    return null;
  }
  return { status: entry.status, body: entry.body };
}

export function setCachedPublicJobResponse(
  key: string,
  status: number,
  body: unknown,
  ttlMs: number,
  nowMs = Date.now(),
): void {
  if (status >= 500 || ttlMs <= 0) return;
  const store = getStore();
  if (store.size >= MAX_CACHE_ENTRIES && !store.has(key)) {
    const oldestKey = store.keys().next().value;
    if (oldestKey !== undefined) {
      store.delete(oldestKey);
    }
  }
  store.set(key, {
    status,
    body,
    expiresAt: nowMs + ttlMs,
  });
}

export function invalidatePublicJobsCache(): void {
  getStore().clear();
}
