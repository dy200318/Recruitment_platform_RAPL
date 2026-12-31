import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearLiveSession,
  getStoredRoleHint,
  LIVE_ROLE_HINT_KEY,
  setStoredRoleHint,
} from "@/lib/data/supabase/auth";
import { fetchLiveDatabase } from "@/lib/data/supabase/live-db";
import { apiCachedJson, apiJson } from "@/lib/server/http";
import {
  buildPublicJobDetailCacheKey,
  buildPublicJobsListCacheKey,
  getCachedPublicJobResponse,
  invalidatePublicJobsCache,
  setCachedPublicJobResponse,
} from "@/lib/server/public-jobs-cache";

function installFakeWindow() {
  const store = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, String(v)),
      removeItem: (k: string) => store.delete(k),
      clear: () => store.clear(),
    },
  });
}

describe("Phase 21 — Public jobs cache & hydration optimization", () => {
  const origUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const origKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  beforeEach(() => {
    invalidatePublicJobsCache();
    installFakeWindow();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://demo.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "sb-anon-demo";
  });

  afterEach(() => {
    invalidatePublicJobsCache();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    if (origUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = origUrl;
    if (origKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = origKey;
  });

  it("normalizes public jobs cache keys", () => {
    expect(
      buildPublicJobsListCacheKey({
        query: "  Java ",
        location: "Germany",
        category: "Engineering",
        limit: 25,
      }),
    ).toBe(
      buildPublicJobsListCacheKey({
        query: "java",
        location: "germany ",
        category: "engineering",
        limit: 25,
      }),
    );
    expect(buildPublicJobDetailCacheKey(" Job-Java-Dev ")).toBe(
      "detail:job-java-dev",
    );
  });

  it("caches 200 and 404 responses with TTL, ignores 5xx, invalidates, and stays bounded", () => {
    const key = buildPublicJobDetailCacheKey("job-java-dev");
    setCachedPublicJobResponse(key, 200, { id: "job-java-dev" }, 15_000, 1_000);
    expect(getCachedPublicJobResponse(key, 15_999)).toEqual({
      status: 200,
      body: { id: "job-java-dev" },
    });
    expect(getCachedPublicJobResponse(key, 16_000)).toBeNull();

    // 404 negative cache works, 5xx is never cached.
    setCachedPublicJobResponse("detail:missing", 404, { code: "NOT_FOUND" }, 5_000, 1_000);
    expect(getCachedPublicJobResponse("detail:missing", 2_000)?.status).toBe(404);
    setCachedPublicJobResponse("detail:err", 502, { code: "DB_ERROR" }, 15_000, 1_000);
    expect(getCachedPublicJobResponse("detail:err", 2_000)).toBeNull();

    // Bounded eviction keeps memory capped at 64 entries.
    invalidatePublicJobsCache();
    for (let i = 0; i < 70; i++) {
      setCachedPublicJobResponse(`k-${i}`, 200, { i }, 15_000, 1_000);
    }
    expect(getCachedPublicJobResponse("k-0", 2_000)).toBeNull();
    expect(getCachedPublicJobResponse("k-69", 2_000)?.body).toEqual({ i: 69 });

    invalidatePublicJobsCache();
    expect(getCachedPublicJobResponse("k-69", 2_000)).toBeNull();
  });

  it("emits Cache-Control and X-Cache headers on apiCachedJson while apiJson stays no-store", () => {
    const hit = apiCachedJson({ items: [] }, 200, {
      cacheControl: "public, max-age=15, s-maxage=30, stale-while-revalidate=60",
      cacheStatus: "HIT",
    });
    expect(hit.headers.get("cache-control")).toContain("s-maxage=30");
    expect(hit.headers.get("x-cache")).toBe("HIT");

    const priv = apiJson({ items: [] }, 200);
    expect(priv.headers.get("cache-control")).toBe("no-store");
  });

  it("persists and clears the non-security role hint", () => {
    expect(getStoredRoleHint()).toBeNull();
    setStoredRoleHint("candidate");
    expect(window.localStorage.getItem(LIVE_ROLE_HINT_KEY)).toBe("candidate");
    expect(getStoredRoleHint()).toBe("candidate");
    clearLiveSession();
    expect(getStoredRoleHint()).toBeNull();
  });

  it("skips recruiter-only tables for candidate roleHint and omits Content-Type on GET", async () => {
    const requestedUrls: string[] = [];
    const getContentTypes: (string | null)[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        requestedUrls.push(url);
        if ((init?.method ?? "GET") === "GET") {
          const hdrs = new Headers(init?.headers);
          getContentTypes.push(hdrs.get("content-type"));
        }
        if (url.includes("/auth/v1/user")) {
          return new Response(
            JSON.stringify({ id: "cand-auth-1", email: "c@example.com" }),
            { status: 200 },
          );
        }
        if (url.includes("/rest/v1/rpc/list_my_applications")) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        return new Response(JSON.stringify([]), { status: 200 });
      }),
    );

    const result = await fetchLiveDatabase("jwt-cand", {
      roleHint: "candidate",
    });
    expect(result.meta.currentRecruiterId).toBeNull();
    expect(getContentTypes.every((ct) => ct === null)).toBe(true);
    expect(requestedUrls.some((u) => u.includes("/rest/v1/clients"))).toBe(false);
    expect(requestedUrls.some((u) => u.includes("/rest/v1/jobs"))).toBe(false);
    expect(requestedUrls.some((u) => u.includes("/rest/v1/stage_history"))).toBe(false);
    expect(requestedUrls.some((u) => u.includes("/rest/v1/notes"))).toBe(false);
    expect(requestedUrls.some((u) => u.includes("/rest/v1/shortlists"))).toBe(false);
    expect(requestedUrls.some((u) => u.includes("/rest/v1/shortlist_items"))).toBe(false);
    expect(requestedUrls.some((u) => u.includes("/rpc/list_my_applications"))).toBe(true);
  });

  it("falls back to full recruiter hydration when a cached candidate hint is stale", async () => {
    const requestedUrls: string[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        requestedUrls.push(url);
        if (url.includes("/auth/v1/user")) {
          return new Response(
            JSON.stringify({ id: "rec-auth-1", email: "r@example.com" }),
            { status: 200 },
          );
        }
        if (url.includes("/rest/v1/recruiters")) {
          return new Response(
            JSON.stringify([
              {
                id: "rec-1",
                agency_id: "ag-1",
                auth_user_id: "rec-auth-1",
                full_name: "Asha Nair",
                email: "r@example.com",
                role: "lead",
                initials: "AN",
              },
            ]),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify([]), { status: 200 });
      }),
    );

    const result = await fetchLiveDatabase("jwt-rec", { roleHint: "candidate" });
    expect(result.meta.currentRecruiterId).toBe("rec-1");
    expect(requestedUrls.some((u) => u.includes("/rest/v1/clients"))).toBe(true);
    expect(requestedUrls.some((u) => u.includes("/rest/v1/jobs"))).toBe(true);
    expect(requestedUrls.some((u) => u.includes("/rest/v1/stage_history"))).toBe(true);
    expect(requestedUrls.some((u) => u.includes("/rest/v1/notes"))).toBe(true);
    expect(requestedUrls.some((u) => u.includes("/rest/v1/shortlists"))).toBe(true);
    expect(requestedUrls.some((u) => u.includes("/rest/v1/shortlist_items"))).toBe(true);
  });
});
