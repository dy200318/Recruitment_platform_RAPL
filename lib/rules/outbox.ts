import type { InterviewMode } from "@/lib/types";

export type OutboxEventStatus =
  | "pending"
  | "processing"
  | "completed"
  | "dead_letter";

export interface OutboxStatusSummary {
  pending: number;
  processing: number;
  completed: number;
  dead_letter: number;
  total: number;
}

export interface OutboxEventPayloadInput {
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  idempotencyKey?: string;
  payload?: Record<string, unknown>;
}

/**
 * Normalizes an outbox event payload by stripping undefined values and ensuring
 * required non-empty fields + optional deterministic idempotency key.
 */
export function buildOutboxEventInput(input: OutboxEventPayloadInput): {
  event_type: string;
  aggregate_type: string;
  aggregate_id: string;
  idempotency_key: string | null;
  payload: Record<string, unknown>;
} {
  const eventType = input.eventType.trim();
  const aggregateType = input.aggregateType.trim();
  const aggregateId = input.aggregateId.trim();
  if (!eventType || !aggregateType || !aggregateId) {
    throw new Error(
      "Outbox event requires non-empty eventType, aggregateType, and aggregateId.",
    );
  }

  const cleanPayload: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input.payload ?? {})) {
    if (value !== undefined) {
      cleanPayload[key] = value;
    }
  }

  const cleanIdempotencyKey = input.idempotencyKey?.trim() || null;

  return {
    event_type: eventType,
    aggregate_type: aggregateType,
    aggregate_id: aggregateId,
    idempotency_key: cleanIdempotencyKey,
    payload: cleanPayload,
  };
}

export function summarizeOutboxStatuses(
  events: { status: OutboxEventStatus }[],
): OutboxStatusSummary {
  const summary: OutboxStatusSummary = {
    pending: 0,
    processing: 0,
    completed: 0,
    dead_letter: 0,
    total: 0,
  };
  for (const ev of events) {
    summary[ev.status] += 1;
    summary.total += 1;
  }
  return summary;
}

export function canRetryOutboxEvent(status: OutboxEventStatus): boolean {
  return status === "dead_letter";
}

export function formatInterviewModeLabel(mode: InterviewMode): string {
  switch (mode) {
    case "video":
      return "Video call";
    case "phone":
      return "Phone screen";
    case "onsite":
      return "Onsite";
  }
}
