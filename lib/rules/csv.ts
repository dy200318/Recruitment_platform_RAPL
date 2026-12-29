/**
 * Formula-injection-safe CSV exporter for recruiter candidate exports.
 * Neutralizes spreadsheet formulas (=, +, -, @, tab, CR) per OWASP guidance.
 */

export function escapeCsvCell(raw: string | number | null | undefined): string {
  const str = String(raw ?? "");
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replaceAll('"', '""')}"`;
  }
  return neutralized;
}

export interface CandidateCsvRow {
  fullName: string;
  currentRole: string;
  city: string;
  expMonths: number;
  noticeDays: number;
  stage: string;
  jobTitle: string;
  skills: string[];
}

export function buildCandidatesCsv(rows: CandidateCsvRow[]): string {
  const headers = [
    "Full Name",
    "Current Role",
    "City",
    "Experience (Months)",
    "Notice (Days)",
    "Stage",
    "Job Title",
    "Skills",
  ];

  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.fullName,
        r.currentRole,
        r.city,
        r.expMonths,
        r.noticeDays,
        r.stage,
        r.jobTitle,
        r.skills.join("; "),
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }
  return lines.join("\r\n");
}
