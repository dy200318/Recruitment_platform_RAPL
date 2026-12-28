import { describe, expect, it } from "vitest";
import { getSupabaseConfig } from "@/lib/data/supabase/env";
import { initMockDatabase } from "@/lib/data/mock";
import {
  MAX_RESUME_BYTES,
  projectPublicShortlistCandidate,
  validateConsentRecord,
  validateResumeUpload,
} from "@/lib/rules/privacy";
import { formatDateTime, formatShortDate } from "@/lib/utils";

describe("Client shortlist privacy projection", () => {
  it("exposes only permitted fields and strips private contact/CTC data", () => {
    const db = initMockDatabase();
    const candidate = db.candidates[0]!;
    const projected = projectPublicShortlistCandidate(candidate);

    expect(projected.fullName).toBe(candidate.fullName);
    expect(projected.currentRole).toBe(candidate.currentRole);
    expect(projected.expMonths).toBe(candidate.expMonths);
    expect(projected.city).toBe(candidate.city);
    expect(projected.noticeDays).toBe(candidate.noticeDays);
    expect(projected.skills).toEqual(candidate.skills);
    expect(projected.summary).toBe(candidate.parsedResume.summary);

    const record = projected as unknown as Record<string, unknown>;
    expect(record.email).toBeUndefined();
    expect(record.phone).toBeUndefined();
    expect(record.expectedCtc).toBeUndefined();
    expect(record.parsedResume).toBeUndefined();
  });
});

describe("Resume upload validation", () => {
  it("accepts valid PDF and DOCX files up to 5 MB", () => {
    expect(
      validateResumeUpload({
        fileName: "meera_cv.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1024 * 450,
      }),
    ).toEqual({ ok: true });

    expect(
      validateResumeUpload({
        fileName: "resume.DOCX",
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        sizeBytes: MAX_RESUME_BYTES,
      }),
    ).toEqual({ ok: true });
  });

  it("rejects unsupported extensions, mismatched mime types, empty files, and oversized files", () => {
    expect(
      validateResumeUpload({ fileName: "malware.exe", sizeBytes: 100 }).ok,
    ).toBe(false);
    expect(
      validateResumeUpload({
        fileName: "fake.pdf",
        mimeType: "image/png",
        sizeBytes: 1024,
      }).ok,
    ).toBe(false);
    expect(
      validateResumeUpload({ fileName: "empty.pdf", sizeBytes: 0 }).ok,
    ).toBe(false);
    expect(
      validateResumeUpload({
        fileName: "huge.pdf",
        mimeType: "application/pdf",
        sizeBytes: MAX_RESUME_BYTES + 1,
      }).ok,
    ).toBe(false);
  });
});

describe("Consent record validation", () => {
  it("requires explicit acceptance and a non-empty version", () => {
    expect(
      validateConsentRecord({ accepted: false, version: "consent-v1.0" }).ok,
    ).toBe(false);
    expect(
      validateConsentRecord({ accepted: true, version: "   " }).ok,
    ).toBe(false);
    expect(
      validateConsentRecord({ accepted: true, version: "consent-v1.0" }),
    ).toEqual({ ok: true });
  });
});

describe("Supabase Stage B config check", () => {
  it("reports missing env vars cleanly without throwing", () => {
    expect(getSupabaseConfig({})).toEqual({
      ok: false,
      missing: ["SUPABASE_URL", "SUPABASE_ANON_KEY"],
    });
  });

  it("normalizes trailing slashes when configured", () => {
    expect(
      getSupabaseConfig({
        SUPABASE_URL: "https://example.supabase.co///",
        SUPABASE_ANON_KEY: "anon-test-key",
      }),
    ).toEqual({
      ok: true,
      config: {
        url: "https://example.supabase.co",
        anonKey: "anon-test-key",
        serviceRoleKey: undefined,
      },
    });
  });
});

describe("Deterministic IST date formatting (hydration-safe)", () => {
  it("formats dates consistently in Asia/Kolkata regardless of host timezone", () => {
    expect(formatShortDate("2026-12-24T15:30:00Z")).toBe("24 Dec");
    expect(formatDateTime("2026-12-24T15:30:00Z")).toBe("24 Dec, 9:00 pm");
  });
});
