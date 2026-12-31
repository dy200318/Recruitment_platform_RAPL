import { describe, expect, it } from "vitest";
import {
  buildOutboxEventInput,
  canRetryOutboxEvent,
  formatInterviewModeLabel,
  summarizeOutboxStatuses,
} from "@/lib/rules/outbox";
import { validateInterviewSchedule } from "@/lib/server/handlers";

describe("Phase 16 — outbox & interview helpers", () => {
  it("normalizes outbox event payloads and strips undefined fields", () => {
    const out = buildOutboxEventInput({
      eventType: "  interview.scheduled  ",
      aggregateType: "application",
      aggregateId: "app-123",
      idempotencyKey: "  interview.scheduled:app-123  ",
      payload: {
        mode: "video",
        meetingUrl: undefined,
        durationMinutes: 30,
      },
    });

    expect(out).toEqual({
      event_type: "interview.scheduled",
      aggregate_type: "application",
      aggregate_id: "app-123",
      idempotency_key: "interview.scheduled:app-123",
      payload: {
        mode: "video",
        durationMinutes: 30,
      },
    });
  });

  it("rejects outbox events missing required identifiers", () => {
    expect(() =>
      buildOutboxEventInput({
        eventType: "   ",
        aggregateType: "application",
        aggregateId: "app-1",
      }),
    ).toThrow(/requires non-empty/i);
  });

  it("summarizes outbox statuses accurately", () => {
    const counts = summarizeOutboxStatuses([
      { status: "pending" },
      { status: "pending" },
      { status: "processing" },
      { status: "completed" },
      { status: "dead_letter" },
    ]);
    expect(counts).toEqual({
      pending: 2,
      processing: 1,
      completed: 1,
      dead_letter: 1,
      total: 5,
    });
  });

  it("allows retrying only dead_letter events", () => {
    expect(canRetryOutboxEvent("dead_letter")).toBe(true);
    expect(canRetryOutboxEvent("pending")).toBe(false);
    expect(canRetryOutboxEvent("processing")).toBe(false);
    expect(canRetryOutboxEvent("completed")).toBe(false);
  });

  it("formats interview mode labels consistently", () => {
    expect(formatInterviewModeLabel("video")).toBe("Video call");
    expect(formatInterviewModeLabel("phone")).toBe("Phone screen");
    expect(formatInterviewModeLabel("onsite")).toBe("Onsite");
  });

  it("validates interview schedule URLs and duration limits", () => {
    const invalidUrl = validateInterviewSchedule({
      applicationId: "app-123",
      scheduledAt: "2027-01-10T10:00:00Z",
      durationMinutes: 30,
      mode: "video",
      meetingUrl: "javascript:alert(1)",
    });
    expect(invalidUrl.ok).toBe(false);

    const valid = validateInterviewSchedule({
      applicationId: "app-123",
      scheduledAt: "2027-01-10T10:00:00Z",
      durationMinutes: 30,
      mode: "video",
      meetingUrl: "https://meet.example.com/room-1",
      interviewerName: "Asha Nair",
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.mode).toBe("video");
      expect(valid.data.durationMinutes).toBe(30);
    }
  });
});
