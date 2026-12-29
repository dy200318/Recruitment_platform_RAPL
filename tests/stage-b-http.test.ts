import { describe, expect, it } from "vitest";
import {
  apiError,
  extractBearerToken,
  mapStageMoveStatusToCode,
  parseJsonObject,
  parseShortlistDecisions,
} from "@/lib/server/http";

describe("Stage B /api/v1 HTTP helpers", () => {
  it("extracts bearer tokens cleanly and rejects malformed headers", () => {
    expect(extractBearerToken("Bearer abc.def.ghi")).toBe("abc.def.ghi");
    expect(extractBearerToken("bearer   tok-123  ")).toBe("tok-123");
    expect(extractBearerToken("Basic xyz")).toBeNull();
    expect(extractBearerToken("Bearer   ")).toBeNull();
    expect(extractBearerToken(null)).toBeNull();
  });

  it("returns standard { error, code } envelope with no-store cache headers", async () => {
    const res = apiError("Conflict occurred", "VERSION_CONFLICT", 409);
    expect(res.status).toBe(409);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      error: "Conflict occurred",
      code: "VERSION_CONFLICT",
    });
  });

  it("maps stage move statuses to deterministic error codes", () => {
    expect(mapStageMoveStatusToCode(409)).toBe("VERSION_CONFLICT");
    expect(mapStageMoveStatusToCode(400)).toBe("RULE_VIOLATION");
  });

  it("parses JSON objects safely and rejects arrays or malformed JSON", async () => {
    const okReq = new Request("http://localhost/test", {
      method: "POST",
      body: JSON.stringify({ hello: "world" }),
    });
    expect(await parseJsonObject(okReq)).toEqual({
      ok: true,
      data: { hello: "world" },
    });

    const arrReq = new Request("http://localhost/test", {
      method: "POST",
      body: JSON.stringify([1, 2, 3]),
    });
    expect((await parseJsonObject(arrReq)).ok).toBe(false);

    const badReq = new Request("http://localhost/test", {
      method: "POST",
      body: "{not-json",
    });
    expect((await parseJsonObject(badReq)).ok).toBe(false);
  });

  it("filters shortlist decisions strictly to valid accepted/rejected items", () => {
    const parsed = parseShortlistDecisions([
      { applicationId: "app-1", decision: "accepted", comment: "Strong" },
      { applicationId: "app-2", decision: "pending", comment: "Skip" },
      { applicationId: "", decision: "rejected" },
      null,
      { applicationId: "app-3", decision: "rejected", comment: 42 },
    ]);

    expect(parsed).toEqual([
      { applicationId: "app-1", decision: "accepted", comment: "Strong" },
      { applicationId: "app-3", decision: "rejected", comment: undefined },
    ]);
  });
});
