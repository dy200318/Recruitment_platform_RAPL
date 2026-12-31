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
const IN_FLIGHT_SLOT = "__ra_public_jobs_inflight__";
const EPOCH_SLOT = "__ra_public_jobs_cache_epoch__";

type CachedPayload = { status: number; body: unknown };
type CacheState = typeof globalThis & {
  [CACHE_SLOT]?: Map<string, CacheEntry>;
  [IN_FLIGHT_SLOT]?: Map<string, Promise<CachedPayload>>;
  [EPOCH_SLOT]?: number;
};

function getState(): CacheState {
  const g = globalThis as CacheState;
  if (!g[CACHE_SLOT]) g[CACHE_SLOT] = new Map<string, CacheEntry>();
  if (!g[IN_FLIGHT_SLOT]) g[IN_FLIGHT_SLOT] = new Map<string, Promise<CachedPayload>>();
  if (typeof g[EPOCH_SLOT] !== "number") g[EPOCH_SLOT] = 0;
  return g;
}

function getStore(): Map<string, CacheEntry> {
  return getState()[CACHE_SLOT]!;
}

function getInFlight(): Map<string, Promise<CachedPayload>> {
  return getState()[IN_FLIGHT_SLOT]!;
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
): CachedPayload | null {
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

/**
 * Serves a cached value when warm, or coalesces concurrent cold misses onto
 * a single in-flight loader promise to prevent Supabase stampedes.
 * Uses an invalidation epoch so an older in-flight fetch never repopulates a
 * cache entry invalidated by a concurrent job close/hire.
 */
export async function getOrLoadPublicJobResponse(
  key: string,
  loader: () => Promise<{ status: number; body: unknown; ttlMs: number }>,
): Promise<{ status: number; body: unknown; cacheStatus: "HIT" | "MISS" }> {
  const cached = getCachedPublicJobResponse(key);
  if (cached) {
    return { ...cached, cacheStatus: "HIT" };
  }

  const inFlight = getInFlight();
  const existing = inFlight.get(key);
  if (existing) {
    const shared = await existing;
    return { ...shared, cacheStatus: "HIT" };
  }

  const state = getState();
  const epoch = state[EPOCH_SLOT]!;
  const pending = loader()
    .then((result) => {
      if (state[EPOCH_SLOT] === epoch) {
        setCachedPublicJobResponse(key, result.status, result.body, result.ttlMs);
      }
      return { status: result.status, body: result.body };
    })
    .finally(() => {
      if (inFlight.get(key) === pending) {
        inFlight.delete(key);
      }
    });

  inFlight.set(key, pending);
  const loaded = await pending;
  return { ...loaded, cacheStatus: "MISS" };
}

export function invalidatePublicJobsCache(): void {
  const state = getState();
  state[EPOCH_SLOT] = (state[EPOCH_SLOT] ?? 0) + 1;
  state[CACHE_SLOT]!.clear();
  state[IN_FLIGHT_SLOT]!.clear();
}
