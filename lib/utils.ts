import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatExperience(expMonths: number): string {
  const years = Math.floor(expMonths / 12);
  const months = expMonths % 12;
  if (years === 0) return `${months}m`;
  if (months === 0) return `${years}y`;
  return `${years}y ${months}m`;
}

export function daysBetween(isoDate: string, referenceIso = "2026-12-24T10:00:00Z"): number {
  const start = new Date(isoDate).getTime();
  const ref = new Date(referenceIso).getTime();
  const diff = Math.max(0, ref - start);
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

const DISPLAY_TIMEZONE = "Asia/Kolkata";

const SHORT_DATE_FMT = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  timeZone: DISPLAY_TIMEZONE,
});

const DATE_TIME_FMT = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: DISPLAY_TIMEZONE,
});

function getPartsMap(fmt: Intl.DateTimeFormat, isoDate: string): Record<string, string> {
  const parts: Record<string, string> = {};
  for (const part of fmt.formatToParts(new Date(isoDate))) {
    parts[part.type] = part.value;
  }
  return parts;
}

export function formatShortDate(isoDate: string): string {
  const p = getPartsMap(SHORT_DATE_FMT, isoDate);
  return `${p.day} ${p.month}`;
}

export function formatDateTime(isoDate: string): string {
  const p = getPartsMap(DATE_TIME_FMT, isoDate);
  return `${p.day} ${p.month}, ${p.hour}:${p.minute} ${(p.dayPeriod ?? "").toLowerCase()}`.trim();
}

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function hasUploadedResume(parsedResume: {
  storagePath?: string;
  fileName?: string;
}): boolean {
  const name = (parsedResume.fileName ?? "").trim().toLowerCase();
  return (
    Boolean(parsedResume.storagePath) ||
    (name.length > 0 && name !== "no resume uploaded")
  );
}

export function buildWhatsAppLink(phone: string, message?: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  const base = `https://wa.me/${digits}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

const CALENDAR_MONTH_FMT = new Intl.DateTimeFormat("en-US", {
  month: "long",
  timeZone: DISPLAY_TIMEZONE,
});

const CALENDAR_WEEKDAY_FMT = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  timeZone: DISPLAY_TIMEZONE,
});

const CALENDAR_DAY_FMT = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  timeZone: DISPLAY_TIMEZONE,
});

export function getCalendarTileParts(isoDate: string): {
  month: string;
  day: string;
  weekday: string;
} {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) {
    return { month: "Date", day: "—", weekday: "TBD" };
  }
  return {
    month: CALENDAR_MONTH_FMT.format(d),
    day: CALENDAR_DAY_FMT.format(d),
    weekday: CALENDAR_WEEKDAY_FMT.format(d),
  };
}

function toGoogleCalendarStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export function buildGoogleCalendarUrl(input: {
  title: string;
  startIso: string;
  durationMinutes?: number;
  location?: string;
  details?: string;
}): string {
  const start = new Date(input.startIso);
  if (Number.isNaN(start.getTime())) {
    return "https://calendar.google.com/calendar/";
  }
  const durationMs = Math.max(15, input.durationMinutes ?? 30) * 60 * 1000;
  const end = new Date(start.getTime() + durationMs);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: input.title,
    dates: `${toGoogleCalendarStamp(start)}/${toGoogleCalendarStamp(end)}`,
  });
  if (input.location?.trim()) params.set("location", input.location.trim());
  if (input.details?.trim()) params.set("details", input.details.trim());
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function formatHiringCode(tokenOrId: string): string {
  const cleaned = tokenOrId.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const suffix = cleaned.slice(-6).padStart(5, "0");
  return `RA-${suffix}`;
}

export function formatExpiryCountdown(
  expiresAtIso: string,
  nowMs: number = Date.now(),
): string {
  const expiresMs = new Date(expiresAtIso).getTime();
  if (Number.isNaN(expiresMs)) return "Active link";
  const diffHours = Math.ceil((expiresMs - nowMs) / (1000 * 60 * 60));
  if (diffHours <= 0) return "Expired";
  if (diffHours <= 48) return `Expires in ${diffHours} hr${diffHours === 1 ? "" : "s"}`;
  const diffDays = Math.ceil(diffHours / 24);
  return `Expires in ${diffDays} days`;
}
