import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sbGetAll } from "@/lib/data/supabase/live-db";
import {
  getCachedPublicJobResponse,
  getOrLoadPublicJobResponse,
  invalidatePublicJobsCache,
} from "@/lib/server/public-jobs-cache";
import { hasUploadedResume } from "@/lib/utils";

describe("Phase 22 — Stress-test fixes", () => {
  const origUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const origKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  beforeEach(() => {
    invalidatePublicJobsCache();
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

  it("paginates PostgREST responses beyond 1,000 rows using Range headers", async () => {
    const ranges: (string | null)[] = [];
    const totalRows = 2_450;

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
        const hdrs = new Headers(init?.headers);
        const range = hdrs.get("range");
        ranges.push(range);
        const [start, end] = (range ?? "0-999").split("-").map(Number);
        const count = Math.max(0, Math.min(end + 1, totalRows) - start);
        const body = Array.from({ length: count }, (_, idx) => ({
          id: `row-${start + idx}`,
        }));
        return new Response(JSON.stringify(body), { status: 200 });
      }),
    );

    const rows = await sbGetAll<{ id: string }>(
      "stage_history?order=at.desc,id.desc",
      "jwt-test",
    );
    expect(rows).toHaveLength(2_450);
    expect(rows[0]).toEqual({ id: "row-0" });
    expect(rows[2_449]).toEqual({ id: "row-2449" });
    expect(ranges).toEqual(["0-999", "1000-1999", "2000-2999"]);
  });

  it("stops after a single request when fewer than pageSize rows exist", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify([{ id: "r1" }]), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const rows = await sbGetAll<{ id: string }>("candidates?order=created_at.desc", "jwt-test");
    expect(rows).toEqual([{ id: "r1" }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("coalesces concurrent cold public-job requests into a single loader call", async () => {
    let resolveLoader!: (value: { status: number; body: unknown; ttlMs: number }) => void;
    const loader = vi.fn().mockImplementation(
      () =>
        new Promise<{ status: number; body: unknown; ttlMs: number }>((resolve) => {
          resolveLoader = resolve;
        }),
    );

    const p1 = getOrLoadPublicJobResponse("list:25|||", loader);
    const p2 = getOrLoadPublicJobResponse("list:25|||", loader);
    const p3 = getOrLoadPublicJobResponse("list:25|||", loader);

    expect(loader).toHaveBeenCalledTimes(1);

    resolveLoader({ status: 200, body: { items: [{ id: "j1" }] }, ttlMs: 15_000 });
    const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
    expect(r1.cacheStatus).toBe("MISS");
    expect(r2.cacheStatus).toBe("HIT");
    expect(r3.cacheStatus).toBe("HIT");
    expect(r1.body).toEqual({ items: [{ id: "j1" }] });
    expect(r2.body).toEqual({ items: [{ id: "j1" }] });
    expect(r3.body).toEqual({ items: [{ id: "j1" }] });
  });

  it("does not allow an invalidated in-flight loader to repopulate the cache", async () => {
    let resolveStale!: (value: { status: number; body: unknown; ttlMs: number }) => void;
    const pending = getOrLoadPublicJobResponse(
      "detail:job-fill",
      () =>
        new Promise((resolve) => {
          resolveStale = resolve;
        }),
    );

    invalidatePublicJobsCache();
    resolveStale({ status: 200, body: { id: "job-fill" }, ttlMs: 15_000 });
    await pending;

    expect(getCachedPublicJobResponse("detail:job-fill")).toBeNull();
  });

  it("accurately distinguishes uploaded vs placeholder resumes", () => {
    expect(hasUploadedResume({ fileName: "No resume uploaded" })).toBe(false);
    expect(hasUploadedResume({ fileName: "  no resume uploaded  " })).toBe(false);
    expect(hasUploadedResume({ fileName: "" })).toBe(false);
    expect(hasUploadedResume({ fileName: "neha_jose_cv.pdf" })).toBe(true);
    expect(
      hasUploadedResume({
        fileName: "No resume uploaded",
        storagePath: "ag-1/cand-1/cv.pdf",
      }),
    ).toBe(true);
  });
});
