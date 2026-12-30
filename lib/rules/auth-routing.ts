/**
 * Pure helpers for standalone candidate login, post-auth role routing,
 * and pending consent handoff across OAuth / magic-link redirects.
 */

export const PENDING_CONSENT_KEY = "ra_pending_consent";
export const PENDING_FULL_NAME_KEY = "ra_pending_full_name";
export const DEFAULT_CONSENT_VERSION = "consent-v1.0 (Dec 2026)";

export function resolvePostLoginPath(isRecruiter: boolean): "/dashboard/" | "/portal/" {
  return isRecruiter ? "/dashboard/" : "/portal/";
}

export function deriveCandidateNameFromEmail(email: string): string {
  const local = email.trim().split("@")[0] ?? "";
  const words = local
    .split(/[._-]+/)
    .map((w) => w.trim())
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  return words.length > 0 ? words.join(" ") : "Candidate";
}
