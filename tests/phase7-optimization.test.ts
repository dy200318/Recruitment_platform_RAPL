import { describe, expect, it } from "vitest";
import { initMockDatabase } from "@/lib/data/mock";
import {
  computeJobHealthMetrics,
  getPaginationRange,
  paginateItems,
  pickPrimarySearchKeyword,
} from "@/lib/rules/job-insights";

describe("Phase 7 job health diagnostics & 3-bucket metrics", () => {
  it("computes responses, hot leads, and non-applied matched DB counts", () => {
    const db = initMockDatabase();
    const nursingJob = db.jobs.find((j) => j.id === "job-nursing-de")!;
    const metrics = computeJobHealthMetrics(
      nursingJob,
      db.applications,
      db.candidates,
    );

    expect(metrics.responsesCount).toBeGreaterThan(0);
    expect(metrics.hotLeadsCount).toBeGreaterThan(0);
    expect(metrics.hotLeadsCount).toBeLessThanOrEqual(metrics.responsesCount);
    expect(metrics.diagnostic).toBeNull();
  });

  it("flags open jobs with zero responses, paused jobs, and closed jobs", () => {
    const db = initMockDatabase();
    const baseJob = db.jobs[0]!;

    const emptyOpen = computeJobHealthMetrics(
      { ...baseJob, id: "empty-job", status: "open" },
      [],
      db.candidates,
    );
    expect(emptyOpen.diagnostic?.severity).toBe("warning");
    expect(emptyOpen.diagnostic?.headline).toContain("0 responses");

    const paused = computeJobHealthMetrics(
      { ...baseJob, status: "on_hold" },
      db.applications,
      db.candidates,
    );
    expect(paused.diagnostic?.headline).toContain("paused");

    const closed = computeJobHealthMetrics(
      { ...baseJob, status: "closed" },
      db.applications,
      db.candidates,
    );
    expect(closed.diagnostic?.severity).toBe("error");
    expect(closed.diagnostic?.headline).toContain("closed");
  });
});

describe("Pagination helpers", () => {
  it("slices and clamps out-of-range page numbers safely", () => {
    const data = Array.from({ length: 12 }, (_, i) => i + 1);
    expect(paginateItems(data, 1, 5)).toEqual({
      pageItems: [1, 2, 3, 4, 5],
      page: 1,
      totalPages: 3,
    });
    expect(paginateItems(data, 99, 5)).toEqual({
      pageItems: [11, 12],
      page: 3,
      totalPages: 3,
    });
    expect(paginateItems(data, -2, 5).page).toBe(1);
  });

  it("formats compact ellipsis pagination ranges like WorkIndia", () => {
    expect(getPaginationRange(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(getPaginationRange(1, 12)).toEqual([1, 2, "...", 12]);
    expect(getPaginationRange(6, 12)).toEqual([1, "...", 5, 6, 7, "...", 12]);
    expect(getPaginationRange(12, 12)).toEqual([1, "...", 11, 12]);
  });

  it("picks meaningful primary search keywords instead of leading modifiers", () => {
    expect(pickPrimarySearchKeyword("Registered Nurse (GNM) — Germany")).toBe(
      "nurse",
    );
    expect(pickPrimarySearchKeyword("Heavy Truck Driver — Europe")).toBe("truck");
    expect(
      pickPrimarySearchKeyword("Senior Software Developer - Nuremburge"),
    ).toBe("software");
    expect(pickPrimarySearchKeyword("Senior Java Developer")).toBe("java");
    expect(pickPrimarySearchKeyword("Data Analyst")).toBe("data");
    expect(pickPrimarySearchKeyword("Ausbildung — Hospitality")).toBe(
      "hospitality",
    );
  });
});
