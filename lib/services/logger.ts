/**
 * Structured JSON logger with automatic PII & secret redaction.
 * Safe in both server route handlers and browser diagnostics (Blueprint pp. 12, 15).
 */

export type LogLevel = "info" | "warn" | "error";

export interface StructuredLogEntry {
  timestamp: string;
  level: LogLevel;
  event: string;
  service: string;
  context: Record<string, unknown>;
}

const SENSITIVE_KEY_PATTERN =
  /^(authorization|cookie|password|secret|token|access_?token|refresh_?token|api_?key|service_?role_?key|email|phone|ssn)$/i;

const EMAIL_VALUE_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER_VALUE_PATTERN = /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi;

export function redactString(value: string): string {
  return value
    .replace(BEARER_VALUE_PATTERN, "Bearer [REDACTED]")
    .replace(EMAIL_VALUE_PATTERN, "[REDACTED_EMAIL]");
}

export function redactSensitive(value: unknown, depth = 0): unknown {
  if (depth > 5) return "[TRUNCATED]";
  if (typeof value === "string") return redactString(value);
  if (
    value === null ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SENSITIVE_KEY_PATTERN.test(key)
        ? "[REDACTED]"
        : redactSensitive(val, depth + 1);
    }
    return out;
  }
  return String(value);
}

export function formatLogEntry(
  level: LogLevel,
  event: string,
  context: Record<string, unknown> = {},
  service = "right-advisors-platform",
): StructuredLogEntry {
  return {
    timestamp: new Date().toISOString(),
    level,
    event,
    service,
    context: redactSensitive(context) as Record<string, unknown>,
  };
}

export function logEvent(
  level: LogLevel,
  event: string,
  context: Record<string, unknown> = {},
): StructuredLogEntry {
  const entry = formatLogEntry(level, event, context);
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
  return entry;
}
