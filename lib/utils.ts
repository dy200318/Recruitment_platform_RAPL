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

export function buildWhatsAppLink(phone: string, message?: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  const base = `https://wa.me/${digits}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
