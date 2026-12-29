import { describe, expect, it } from "vitest";
import { initMockDatabase } from "@/lib/data/mock";
import { buildCandidateSuggestions } from "@/lib/rules/search";

describe("Predictive candidate search suggestions", () => {
  it("returns empty suggestions for blank queries", () => {
    const db = initMockDatabase();
    expect(
      buildCandidateSuggestions("   ", db.candidates, db.applications, db.jobs),
    ).toEqual({
      candidates: [],
      skills: [],
      cities: [],
      totalMatches: 0,
    });
  });

  it("ranks name prefix matches above role/skill matches and suggests matching skills", () => {
    const db = initMockDatabase();
    const res = buildCandidateSuggestions(
      "meera",
      db.candidates,
      db.applications,
      db.jobs,
    );
    expect(res.candidates[0]?.fullName.toLowerCase()).toContain("meera");
    expect(res.totalMatches).toBeGreaterThan(0);

    const skillRes = buildCandidateSuggestions(
      "icu",
      db.candidates,
      db.applications,
      db.jobs,
    );
    expect(skillRes.skills.some((s) => s.toLowerCase().includes("icu"))).toBe(
      true,
    );
  });

  it("returns zero matches cleanly when no candidate matches", () => {
    const db = initMockDatabase();
    const res = buildCandidateSuggestions(
      "zzzznotfound",
      db.candidates,
      db.applications,
      db.jobs,
    );
    expect(res.totalMatches).toBe(0);
    expect(res.candidates).toEqual([]);
  });
});
