import { describe, expect, it } from "vitest";
import { initMockDatabase } from "@/lib/data/mock";
import { buildCandidateDataExport } from "@/lib/rules/privacy";
import { formatLogEntry, redactSensitive } from "@/lib/services/logger";

describe("Structured logger PII & secret redaction", () => {
  it("redacts sensitive keys and scrubs inline emails and bearer tokens", () => {
    const redacted = redactSensitive({
      authorization: "Bearer secret.jwt.token",
      apiKey: "re_12345",
      email: "user@example.com",
      nested: {
        phone: "+91 99999 00000",
        note: "Contacted alice@example.org with Bearer abc.def",
      },
      count: 3,
      ok: true,
    });

    expect(redacted).toEqual({
      authorization: "[REDACTED]",
      apiKey: "[REDACTED]",
      email: "[REDACTED]",
      nested: {
        phone: "[REDACTED]",
        note: "Contacted [REDACTED_EMAIL] with Bearer [REDACTED]",
      },
      count: 3,
      ok: true,
    });

    const entry = formatLogEntry("info", "resume.uploaded", {
      token: "secret",
      fileName: "cv.pdf",
    });
    expect(entry.level).toBe("info");
    expect(entry.event).toBe("resume.uploaded");
    expect(entry.context).toEqual({ token: "[REDACTED]", fileName: "cv.pdf" });
  });
});

describe("Privacy data export (GDPR / DPDP)", () => {
  it("exports candidate profile, resume metadata, and applications without private recruiter notes", () => {
    const db = initMockDatabase();
    const candidate = db.candidates[0]!;
    const exported = buildCandidateDataExport(candidate, db.applications);

    expect(exported.schemaVersion).toBe("1.0");
    expect(exported.profile.id).toBe(candidate.id);
    expect(exported.profile.fullName).toBe(candidate.fullName);
    expect(exported.applications.length).toBeGreaterThan(0);

    const serialized = JSON.stringify(exported);
    expect(serialized).not.toContain('"notes"');
    expect(serialized).not.toContain('"history"');
    expect(serialized).not.toContain('"storagePath"');
  });
});
