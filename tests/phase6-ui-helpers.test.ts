import { describe, expect, it } from "vitest";
import {
  buildGoogleCalendarUrl,
  formatExpiryCountdown,
  formatHiringCode,
  getCalendarTileParts,
} from "@/lib/utils";

describe("Phase 6 Hiring Order & Calendar helpers", () => {
  it("formats deterministic hiring codes", () => {
    expect(formatHiringCode("demo-shortlist-01")).toBe("RA-LIST01");
    expect(formatHiringCode("ab")).toBe("RA-000AB");
  });

  it("formats expiry countdowns deterministically", () => {
    const base = new Date("2026-12-29T10:00:00Z").getTime();
    expect(formatExpiryCountdown("2026-12-29T09:00:00Z", base)).toBe("Expired");
    expect(formatExpiryCountdown("2026-12-30T10:00:00Z", base)).toBe(
      "Expires in 24 hrs",
    );
    expect(formatExpiryCountdown("2027-01-03T10:00:00Z", base)).toBe(
      "Expires in 5 days",
    );
  });

  it("extracts IST calendar tear-off tile parts", () => {
    expect(getCalendarTileParts("2026-12-29T08:00:00Z")).toEqual({
      month: "December",
      day: "29",
      weekday: "Tuesday",
    });
    expect(getCalendarTileParts("bad-date")).toEqual({
      month: "Date",
      day: "—",
      weekday: "TBD",
    });
  });

  it("builds a valid Google Calendar template URL without OAuth", () => {
    const url = buildGoogleCalendarUrl({
      title: "Meera — Nursing Interview",
      startIso: "2026-12-30T08:00:00Z",
      durationMinutes: 30,
      location: "Hamburg, Germany",
      details: "Video call",
    });
    expect(url).toContain("https://calendar.google.com/calendar/render?");
    expect(url).toContain("action=TEMPLATE");
    expect(url).toContain("dates=20261230T080000Z%2F20261230T083000Z");
    expect(url).toContain("location=Hamburg%2C+Germany");
  });
});
