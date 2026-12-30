import { describe, expect, it } from "vitest";
import { buildGoogleOAuthUrl } from "@/lib/data/supabase/auth";
import {
  buildSafeResumeStoragePath,
  handleMoveStage,
  handleResumeUploadCheck,
  resolveDecisionEmailEntries,
  sanitizeFileName,
  sanitizeInternalPath,
  validateInterviewSchedule,
} from "@/lib/server/handlers";
import {
  buildClientDecisionEmail,
  buildShortlistInviteEmail,
  isResendConfigured,
  isSmtpConfigured,
  queueEmailPreviewOrSend,
} from "@/lib/services/email";
import {
  normalizeParsedResume,
  parseResumeHeuristic,
} from "@/lib/services/resume-parser";

describe("Stage B email builders", () => {
  it("builds client shortlist invite without leaking private data", async () => {
    const msg = buildShortlistInviteEmail({
      to: "katrin@example.demo",
      clientContactName: "Dr. Katrin Weber",
      jobTitle: "Registered Nurse (GNM) — Germany",
      candidateCount: 3,
      shortlistUrl: "https://right-advisors-demo.onrender.com/s/demo-shortlist-01",
      expiresLabel: "31 Dec",
    });

    expect(msg.subject).toContain("3 candidates");
    expect(msg.text).toContain("no login required");
    expect(msg.html).toContain("Review shortlist");

    expect(isSmtpConfigured({})).toBe(false);
    const queued = await queueEmailPreviewOrSend(msg, {});
    expect(queued.mode).toBe("preview");
  });

  it("escapes HTML and includes accepted/rejected counts in recruiter decision email", () => {
    const msg = buildClientDecisionEmail({
      to: "asha@example.demo",
      recruiterName: "Asha Nair",
      clientContactName: "Dr. Katrin Weber",
      jobTitle: "Registered Nurse <Germany>",
      boardUrl: "https://right-advisors-demo.onrender.com/jobs/job-nursing-de",
      decisions: [
        {
          candidateName: "Meera Krishnan",
          decision: "accepted",
          comment: "Strong ICU <script> background",
        },
        {
          candidateName: "Deepak Mathew",
          decision: "rejected",
        },
      ],
    });

    expect(msg.subject).toContain("1 accepted, 1 rejected");
    expect(msg.html).not.toContain("<script>");
    expect(msg.html).toContain("&lt;script&gt;");
  });
});

describe("Stage B resume parser adapter", () => {
  it("extracts skills, languages, certifications, and years while keeping confirmed=false", () => {
    const parsed = parseResumeHeuristic(
      "ICU Staff Nurse with 4.5 years experience in ICU Care and Ventilator management. Fluent in English, Malayalam, German. Certified GNM, ACLS, Goethe B2.",
    );

    expect(parsed.confirmed).toBe(false);
    expect(parsed.parserSource).toBe("heuristic");
    expect(parsed.expMonths).toBe(54);
    expect(parsed.skills).toContain("ICU Care");
    expect(parsed.languages).toContain("German");
    expect(parsed.certifications).toContain("Goethe B2");
  });

  it("sanitizes malformed LLM payloads safely and enforces confirmed=false", () => {
    const parsed = normalizeParsedResume({
      summary: "",
      skills: ["  Java  ", "java", "", 123],
      expMonths: -5,
      confirmed: true, // must be overridden to false
    });

    expect(parsed.confirmed).toBe(false);
    expect(parsed.skills).toEqual(["Java"]);
    expect(parsed.expMonths).toBeNull();
    expect(parsed.summary.length).toBeGreaterThan(0);
  });
});

describe("Stage B server handlers", () => {
  it("blocks invalid stage transitions before making any network call", async () => {
    const res = await handleMoveStage({
      accessToken: "fake-token",
      applicationId: "app-1",
      fromStage: "sourced",
      toStage: "offer",
      expectedVersion: 1,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(400);
      expect(res.error).toContain("Move blocked");
    }
  });

  it("prevents path traversal and enforces consent + PDF/DOCX <= 5 MB on upload check", () => {
    expect(sanitizeFileName("../../etc/passwd.pdf")).toBe("passwd.pdf");

    const path = buildSafeResumeStoragePath({
      agencyId: "agency-1",
      candidateId: "cand-01",
      fileName: "../My Resume (Final).PDF",
      nowMs: 1700000000000,
    });
    expect(path).toBe("agency-1/cand-01/1700000000000-my-resume-final-.pdf");
    expect(path).not.toContain("..");

    expect(
      handleResumeUploadCheck({
        agencyId: "agency-1",
        candidateId: "cand-01",
        fileName: "cv.pdf",
        mimeType: "application/pdf",
        sizeBytes: 2048,
        consentAccepted: false,
        consentVersion: "consent-v1.0",
      }).ok,
    ).toBe(false);

    const ok = handleResumeUploadCheck({
      agencyId: "agency-1",
      candidateId: "cand-01",
      fileName: "cv.pdf",
      mimeType: "application/pdf",
      sizeBytes: 2048,
      consentAccepted: true,
      consentVersion: "consent-v1.0",
    });
    expect(ok.ok).toBe(true);
  });

  it("builds a clean Google OAuth authorize URL", () => {
    const url = buildGoogleOAuthUrl(
      "https://example.supabase.co///",
      "https://right-advisors-demo.onrender.com/portal",
    );
    expect(url).toBe(
      "https://example.supabase.co/auth/v1/authorize?provider=google&redirect_to=https%3A%2F%2Fright-advisors-demo.onrender.com%2Fportal",
    );
  });

  it("preserves distinct candidate names when multiple candidates share the same shortlist decision", () => {
    const entries = resolveDecisionEmailEntries(
      [
        {
          candidateName: "Meera Krishnan",
          decision: "accepted",
          comment: "Strong ICU background",
        },
        {
          candidateName: "Lakshmi Menon",
          decision: "accepted",
          comment: "Good German level",
        },
        {
          candidateName: "Deepak Mathew",
          decision: "rejected",
          comment: null,
        },
      ],
      [
        { applicationId: "app-1", decision: "accepted", comment: "Strong ICU background" },
        { applicationId: "app-2", decision: "accepted", comment: "Good German level" },
        { applicationId: "app-3", decision: "rejected" },
      ],
    );

    expect(entries).toEqual([
      { candidateName: "Meera Krishnan", decision: "accepted", comment: "Strong ICU background" },
      { candidateName: "Lakshmi Menon", decision: "accepted", comment: "Good German level" },
      { candidateName: "Deepak Mathew", decision: "rejected", comment: undefined },
    ]);
  });

  it("validates interview scheduling payloads strictly", () => {
    const ok = validateInterviewSchedule({
      applicationId: "app-1",
      scheduledAt: "2027-01-05T10:30:00Z",
      durationMinutes: 45,
      mode: "video",
      meetingUrl: "https://meet.example.com/room-1",
      interviewerName: "Dr. Katrin Weber",
    });
    expect(ok.ok).toBe(true);

    expect(
      validateInterviewSchedule({
        applicationId: "app-1",
        scheduledAt: "not-a-date",
        durationMinutes: 45,
        mode: "video",
      }).ok,
    ).toBe(false);

    expect(
      validateInterviewSchedule({
        applicationId: "app-1",
        scheduledAt: "2027-01-05T10:30:00Z",
        durationMinutes: 5,
        mode: "video",
      }).ok,
    ).toBe(false);

    expect(
      validateInterviewSchedule({
        applicationId: "app-1",
        scheduledAt: "2027-01-05T10:30:00Z",
        durationMinutes: 45,
        mode: "video",
        meetingUrl: "javascript:alert(1)",
      }).ok,
    ).toBe(false);
  });

  it("dispatches email via Resend API when configured and falls back cleanly on SMTP/error", async () => {
    const msg = buildShortlistInviteEmail({
      to: "client@example.demo",
      clientContactName: "Dr. Weber",
      jobTitle: "Nurse",
      candidateCount: 2,
      shortlistUrl: "https://example.com/s/abc",
      expiresLabel: "5 Jan",
    });

    expect(isResendConfigured({ RESEND_API_KEY: "re_test", SMTP_FROM: "a@b.com" })).toBe(true);

    const mockOkFetch = (async () =>
      new Response(JSON.stringify({ id: "email_123" }), { status: 200 })) as typeof fetch;
    const sent = await queueEmailPreviewOrSend(
      msg,
      { RESEND_API_KEY: "re_test", SMTP_FROM: "a@b.com" },
      mockOkFetch,
    );
    expect(sent.ok).toBe(true);
    expect(sent.mode).toBe("sent");
    expect(sent.providerId).toBe("email_123");

    const mockErrFetch = (async () =>
      new Response("bad key", { status: 401 })) as typeof fetch;
    const failed = await queueEmailPreviewOrSend(
      msg,
      { RESEND_API_KEY: "re_bad", SMTP_FROM: "a@b.com" },
      mockErrFetch,
    );
    expect(failed.ok).toBe(false);
    expect(failed.mode).toBe("error");

    const smtpOnly = await queueEmailPreviewOrSend(msg, {
      SMTP_HOST: "smtp.example.com",
      SMTP_FROM: "a@b.com",
    });
    expect(smtpOnly.ok).toBe(true);
    expect(smtpOnly.mode).toBe("configured");
  });

  it("blocks external/phishing boardUrl paths and skips empty email recipients", async () => {
    expect(sanitizeInternalPath("/jobs/job-nursing-de")).toBe(
      "/jobs/job-nursing-de",
    );
    expect(sanitizeInternalPath("https://evil.example/phish")).toBe("/dashboard");
    expect(sanitizeInternalPath("//evil.example/phish")).toBe("/dashboard");
    expect(sanitizeInternalPath("javascript:alert(1)")).toBe("/dashboard");
    expect(sanitizeInternalPath("/dashboard\r\nBcc:evil@x.com")).toBe("/dashboard");

    let called = false;
    const guardFetch = (async () => {
      called = true;
      return new Response("should not run", { status: 500 });
    }) as typeof fetch;

    const skipped = await queueEmailPreviewOrSend(
      { to: "   ", subject: "Test", text: "Hi", html: "<p>Hi</p>" },
      { RESEND_API_KEY: "re_test", SMTP_FROM: "a@b.com" },
      guardFetch,
    );
    expect(skipped.ok).toBe(true);
    expect(skipped.mode).toBe("preview");
    expect(called).toBe(false);
  });
});
