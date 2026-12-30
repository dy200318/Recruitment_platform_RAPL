import { describe, expect, it } from "vitest";
import { applyMoveStage, initMockDatabase } from "@/lib/data/mock";
import {
  getJoinedCount,
  getRemainingOpenings,
  isJobFilled,
} from "@/lib/rules/job-insights";

describe("Anti-ghost-job enforcement", () => {
  it("tracks joined count and remaining openings accurately", () => {
    const db = initMockDatabase();
    const job = { ...db.jobs[0]!, id: "job-test", openings: 2 };
    const apps = [
      { ...db.applications[0]!, id: "a1", jobId: "job-test", stage: "joined" as const },
      { ...db.applications[1]!, id: "a2", jobId: "job-test", stage: "offer" as const },
    ];

    expect(getJoinedCount("job-test", apps)).toBe(1);
    expect(getRemainingOpenings(job, apps)).toBe(1);
    expect(isJobFilled(job, apps)).toBe(false);
  });

  it("auto-closes an open job as soon as the final opening moves to joined", () => {
    const base = initMockDatabase();
    const seeded = {
      ...base,
      jobs: [{ ...base.jobs[0]!, id: "job-1-slot", openings: 1, status: "open" as const }],
      applications: [
        { ...base.applications[0]!, id: "app-final", jobId: "job-1-slot", stage: "offer" as const },
      ],
    };

    const moved = applyMoveStage(seeded, "app-final", "joined", "Asha Nair");
    expect(moved.ok).toBe(true);
    expect(moved.db.jobs[0]?.status).toBe("closed");
    expect(isJobFilled(moved.db.jobs[0]!, moved.db.applications)).toBe(true);
    expect(getRemainingOpenings(moved.db.jobs[0]!, moved.db.applications)).toBe(0);
  });
});
