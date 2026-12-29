import { describe, expect, it } from "vitest";
import {
  escapePostgrestFilterTerm,
  parseContentRangeTotal,
} from "@/lib/data/supabase/live-db";

describe("Phase 9 server-side pagination & PostgREST safety helpers", () => {
  it("strips PostgREST control characters from search filters", () => {
    expect(escapePostgrestFilterTerm("  Meera, (ICU)*%  ")).toBe("Meera ICU");
    expect(escapePostgrestFilterTerm('a"b\\c\'d')).toBe("a b c d");
    expect(escapePostgrestFilterTerm("a".repeat(120)).length).toBe(80);
  });

  it("parses Content-Range total counts accurately", () => {
    expect(parseContentRangeTotal("0-9/42")).toBe(42);
    expect(parseContentRangeTotal("*/0")).toBe(0);
    expect(parseContentRangeTotal("0-9/*")).toBeNull();
    expect(parseContentRangeTotal(null)).toBeNull();
    expect(parseContentRangeTotal("malformed")).toBeNull();
  });
});
