import { describe, expect, it } from "vitest";
import { parseSupabaseResponseBody } from "@/lib/data/supabase/live-db";
import { buildCandidatesCsv, escapeCsvCell } from "@/lib/rules/csv";
import {
  extractIdempotencyKey,
  whitelistCandidateMePatch,
} from "@/lib/server/http";

describe("CSV export formula-injection protection", () => {
  it("neutralizes dangerous formula prefixes and quotes special characters", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+SUM(A1:A2)")).toBe("'+SUM(A1:A2)");
    expect(escapeCsvCell("-10")).toBe("'-10");
    expect(escapeCsvCell("@evil")).toBe("'@evil");
    expect(escapeCsvCell('Nurse, "ICU"')).toBe('"Nurse, ""ICU"""');
    expect(escapeCsvCell("Kochi")).toBe("Kochi");
  });

  it("builds a complete RFC-safe CSV without private email/phone columns", () => {
    const csv = buildCandidatesCsv([
      {
        fullName: "Meera Krishnan",
        currentRole: "ICU Nurse",
        city: "Kochi",
        expMonths: 54,
        noticeDays: 30,
        stage: "Submitted",
        jobTitle: "Registered Nurse, Germany",
        skills: ["ICU Care", "Goethe B2"],
      },
    ]);

    expect(csv).toContain("Full Name,Current Role,City");
    expect(csv).not.toContain("Email");
    expect(csv).not.toContain("Phone");
    expect(csv).toContain('"Registered Nurse, Germany"');
    expect(csv).toContain("ICU Care; Goethe B2");
  });
});

describe("/api/v1 idempotency & candidate self-patch whitelisting", () => {
  it("accepts clean Idempotency-Key values and rejects unsafe/oversized headers", () => {
    expect(extractIdempotencyKey("req_abc-123:456")).toBe("req_abc-123:456");
    expect(extractIdempotencyKey("   ")).toBeNull();
    expect(extractIdempotencyKey("bad key with spaces")).toBeNull();
    expect(extractIdempotencyKey("x".repeat(129))).toBeNull();
  });

  it("whitelists only allowed candidate profile columns and drops privileged fields", () => {
    const patch = whitelistCandidateMePatch({
      fullName: "  Ananya Thomas  ",
      currentTitle: "Nurse",
      city: "Hamburg",
      noticeDays: 15,
      expectedCtc: "€3,500/mo",
      skills: ["  BLS  ", "", "ACLS"],
      agency_id: "attacker-agency",
      auth_user_id: "attacker-user",
      role: "admin",
    });

    expect(patch).toEqual({
      full_name: "Ananya Thomas",
      current_title: "Nurse",
      city: "Hamburg",
      notice_days: 15,
      expected_ctc: "€3,500/mo",
      skills: ["BLS", "ACLS"],
    });
  });
});

describe("Supabase empty-body response handling (Prefer: return=minimal)", () => {
  it("returns undefined for 201 empty body and 204 No Content without throwing", async () => {
    expect(
      await parseSupabaseResponseBody(new Response("", { status: 201 })),
    ).toBeUndefined();
    expect(
      await parseSupabaseResponseBody(new Response(null, { status: 204 })),
    ).toBeUndefined();
    expect(
      await parseSupabaseResponseBody(
        new Response(JSON.stringify([{ id: "1" }]), { status: 201 }),
      ),
    ).toEqual([{ id: "1" }]);
  });
});
