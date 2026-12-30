import { describe, expect, it } from "vitest";
import {
  deriveCandidateNameFromEmail,
  resolvePostLoginPath,
} from "@/lib/rules/auth-routing";

describe("Standalone candidate login routing helpers", () => {
  it("routes recruiters to /dashboard/ and candidates to /portal/", () => {
    expect(resolvePostLoginPath(true)).toBe("/dashboard/");
    expect(resolvePostLoginPath(false)).toBe("/portal/");
  });

  it("derives readable fallback names from email addresses", () => {
    expect(deriveCandidateNameFromEmail("ananya.sharma@example.com")).toBe(
      "Ananya Sharma",
    );
    expect(deriveCandidateNameFromEmail("rohan_mehta-01@gmail.com")).toBe(
      "Rohan Mehta 01",
    );
    expect(deriveCandidateNameFromEmail("")).toBe("Candidate");
  });
});
