import { describe, expect, it, vi } from "vitest";
import { resolveAppUrl } from "@/lib/services/email";
import {
  buildOutboxAlertEmail,
  processOutboxEvents,
  verifyOutboxSecret,
  type OutboxQueueRow,
} from "@/lib/services/outbox-processor";

function makeRow(overrides: Partial<OutboxQueueRow> = {}): OutboxQueueRow {
  return {
    id: "obx-1",
    agency_id: "ag-1",
    event_type: "interview.scheduled",
    aggregate_type: "application",
    aggregate_id: "app-42",
    payload: { mode: "video" },
    status: "pending",
    attempts: 0,
    max_attempts: 3,
    ...overrides,
  };
}

describe("Phase 19 — URL resolver & outbox processor", () => {
  it("resolves server-controlled APP_BASE_URL safely", () => {
    expect(resolveAppUrl("/dashboard", "https://app.example.com/")).toBe(
      "https://app.example.com/dashboard",
    );
    expect(resolveAppUrl("/admin", "javascript:alert(1)")).toBe("/admin");
    expect(resolveAppUrl("relative/path", "https://app.example.com")).toBe(
      "https://app.example.com/dashboard",
    );
    expect(resolveAppUrl("/dashboard", undefined)).toBe("/dashboard");
  });

  it("verifies outbox secret using constant-time equality", () => {
    expect(verifyOutboxSecret("super-secret-123", "super-secret-123")).toBe(true);
    expect(verifyOutboxSecret("super-secret-124", "super-secret-123")).toBe(false);
    expect(verifyOutboxSecret("short", "super-secret-123")).toBe(false);
    expect(verifyOutboxSecret("", "super-secret-123")).toBe(false);
    expect(verifyOutboxSecret("abc", "")).toBe(false);
  });

  it("escapes HTML and includes admin URL in outbox alert email", () => {
    const email = buildOutboxAlertEmail(
      makeRow({ event_type: "<script>alert(1)</script>" }),
      "ops@example.com",
      "https://ra.example.com",
    );
    expect(email.to).toBe("ops@example.com");
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
    expect(email.html).toContain("https://ra.example.com/admin");
  });

  it("fails closed when SERVICE_ROLE_KEY is missing", async () => {
    await expect(
      processOutboxEvents({
        env: {
          SUPABASE_URL: "https://example.supabase.co",
          SUPABASE_ANON_KEY: "anon-key",
        },
        fetchImpl: vi.fn() as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/SERVICE_ROLE_KEY/);
  });

  it("claims pending row, sends via Resend, and marks completed", async () => {
    const row = makeRow();
    const calls: { url: string; method?: string; body?: string }[] = [];
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      calls.push({
        url: u,
        method: init?.method,
        body: typeof init?.body === "string" ? init.body : undefined,
      });

      if (u.includes("outbox_events?status=eq.pending")) {
        return new Response(JSON.stringify([row]), { status: 200 });
      }
      if (u.includes("outbox_events?id=eq.obx-1&status=eq.pending")) {
        return new Response(JSON.stringify([{ ...row, status: "processing", attempts: 1 }]), {
          status: 200,
        });
      }
      if (u === "https://api.resend.com/emails") {
        return new Response(JSON.stringify({ id: "resend-1" }), { status: 200 });
      }
      return new Response(null, { status: 204 });
    });

    const summary = await processOutboxEvents({
      env: {
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_ANON_KEY: "anon",
        SERVICE_ROLE_KEY: "srv",
        SHORTLIST_ALERT_EMAIL: "alerts@example.com",
        RESEND_API_KEY: "re_test",
        SMTP_FROM: "Right Advisors <no-reply@example.com>",
        APP_BASE_URL: "https://ra.example.com",
      },
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(summary).toEqual({
      scanned: 1,
      claimed: 1,
      completed: 1,
      retried: 0,
      deadLettered: 0,
      failed: 0,
    });
    const doneCall = calls[calls.length - 1];
    expect(doneCall.method).toBe("PATCH");
    expect(doneCall.body).toContain('"status":"completed"');
  });

  it("skips rows already claimed by a concurrent worker", async () => {
    const row = makeRow();
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes("outbox_events?status=eq.pending")) {
        return new Response(JSON.stringify([row]), { status: 200 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    const summary = await processOutboxEvents({
      env: {
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_ANON_KEY: "anon",
        SERVICE_ROLE_KEY: "srv",
      },
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(summary).toEqual({
      scanned: 1,
      claimed: 0,
      completed: 0,
      retried: 0,
      deadLettered: 0,
      failed: 0,
    });
  });

  it("retries transient failure below max_attempts and redacts error details", async () => {
    const row = makeRow({ attempts: 0, max_attempts: 3 });
    let finalPatchBody = "";
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      if (u.includes("outbox_events?status=eq.pending")) {
        return new Response(JSON.stringify([row]), { status: 200 });
      }
      if (u.includes("outbox_events?id=eq.obx-1&status=eq.pending")) {
        return new Response(JSON.stringify([{ ...row, status: "processing", attempts: 1 }]), {
          status: 200,
        });
      }
      if (u === "https://api.resend.com/emails") {
        return new Response("503 failed for secret@example.com Bearer abc.def", {
          status: 503,
        });
      }
      finalPatchBody = typeof init?.body === "string" ? init.body : "";
      return new Response(null, { status: 204 });
    });

    const summary = await processOutboxEvents({
      env: {
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_ANON_KEY: "anon",
        SERVICE_ROLE_KEY: "srv",
        SHORTLIST_ALERT_EMAIL: "alerts@example.com",
        RESEND_API_KEY: "re_test",
        SMTP_FROM: "Right Advisors <no-reply@example.com>",
      },
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(summary.retried).toBe(1);
    expect(summary.deadLettered).toBe(0);
    expect(finalPatchBody).toContain('"status":"pending"');
    expect(finalPatchBody).toContain("[REDACTED_EMAIL]");
    expect(finalPatchBody).toContain("Bearer [REDACTED]");
  });

  it("moves exhausted event to dead_letter on final attempt", async () => {
    const row = makeRow({ attempts: 2, max_attempts: 3 });
    let finalPatchBody = "";
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      if (u.includes("outbox_events?status=eq.pending")) {
        return new Response(JSON.stringify([row]), { status: 200 });
      }
      if (u.includes("outbox_events?id=eq.obx-1&status=eq.pending")) {
        return new Response(JSON.stringify([{ ...row, status: "processing", attempts: 3 }]), {
          status: 200,
        });
      }
      if (u === "https://api.resend.com/emails") {
        return new Response("down", { status: 500 });
      }
      finalPatchBody = typeof init?.body === "string" ? init.body : "";
      return new Response(null, { status: 204 });
    });

    const summary = await processOutboxEvents({
      env: {
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_ANON_KEY: "anon",
        SERVICE_ROLE_KEY: "srv",
        SHORTLIST_ALERT_EMAIL: "alerts@example.com",
        RESEND_API_KEY: "re_test",
        SMTP_FROM: "Right Advisors <no-reply@example.com>",
      },
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(summary.deadLettered).toBe(1);
    expect(summary.retried).toBe(0);
    expect(finalPatchBody).toContain('"status":"dead_letter"');
    expect(finalPatchBody).toContain('"processed_at"');
  });
});
