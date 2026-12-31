/**
 * Stage B Supabase Auth helpers (REST API — zero extra SDK dependencies).
 * Used behind `DATA_SOURCE=supabase` for Recruiter & Candidate sign-in.
 */
import { getSupabaseConfig } from "./env";

export const LIVE_TOKEN_KEY = "ra_sb_access_token";
export const LIVE_REFRESH_TOKEN_KEY = "ra_sb_refresh_token";
export const LIVE_EXPIRES_AT_KEY = "ra_sb_expires_at";
export const LIVE_ROLE_HINT_KEY = "ra_sb_role_hint";

const DEFAULT_REFRESH_BUFFER_SECONDS = 120;

export interface AuthenticatedUser {
  id: string;
  email?: string;
  role?: string;
}

export interface LiveSession {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number | null;
}

export interface ParsedSupabaseAuthHash {
  accessToken: string | null;
  refreshToken: string | null;
  expiresAt: number | null;
  errorDescription: string | null;
}

export function decodeJwtExpirySeconds(accessToken: string): number | null {
  const parts = accessToken.split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const json =
      typeof atob === "function"
        ? atob(padded)
        : Buffer.from(padded, "base64").toString("utf8");
    const payload = JSON.parse(json) as { exp?: unknown };
    return typeof payload.exp === "number" && Number.isFinite(payload.exp)
      ? Math.floor(payload.exp)
      : null;
  } catch {
    return null;
  }
}

export function parseSupabaseAuthHash(hash: string): ParsedSupabaseAuthHash {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  const errorDescription = params.get("error_description");

  let expiresAt: number | null = null;
  const rawExpiresAt = params.get("expires_at");
  const rawExpiresIn = params.get("expires_in");
  if (rawExpiresAt && Number.isFinite(Number(rawExpiresAt)) && Number(rawExpiresAt) > 0) {
    expiresAt = Math.floor(Number(rawExpiresAt));
  } else if (rawExpiresIn && Number.isFinite(Number(rawExpiresIn)) && Number(rawExpiresIn) > 0) {
    expiresAt = Math.floor(Date.now() / 1000) + Math.floor(Number(rawExpiresIn));
  } else if (accessToken) {
    expiresAt = decodeJwtExpirySeconds(accessToken);
  }

  return {
    accessToken: accessToken || null,
    refreshToken: refreshToken || null,
    expiresAt,
    errorDescription: errorDescription || null,
  };
}

export function getStoredLiveSession(): LiveSession | null {
  if (typeof window === "undefined") return null;
  const accessToken = window.localStorage.getItem(LIVE_TOKEN_KEY);
  if (!accessToken) return null;
  const refreshToken = window.localStorage.getItem(LIVE_REFRESH_TOKEN_KEY);
  const rawExpiresAt = window.localStorage.getItem(LIVE_EXPIRES_AT_KEY);
  const parsedExpiry =
    rawExpiresAt && Number.isFinite(Number(rawExpiresAt))
      ? Math.floor(Number(rawExpiresAt))
      : decodeJwtExpirySeconds(accessToken);
  return {
    accessToken,
    refreshToken: refreshToken || null,
    expiresAt: parsedExpiry,
  };
}

export function storeLiveSession(session: {
  accessToken: string;
  refreshToken?: string | null;
  expiresAt?: number | null;
}): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LIVE_TOKEN_KEY, session.accessToken);
  if (session.refreshToken) {
    window.localStorage.setItem(LIVE_REFRESH_TOKEN_KEY, session.refreshToken);
  } else {
    window.localStorage.removeItem(LIVE_REFRESH_TOKEN_KEY);
  }
  const effectiveExpiry =
    typeof session.expiresAt === "number" && Number.isFinite(session.expiresAt)
      ? Math.floor(session.expiresAt)
      : decodeJwtExpirySeconds(session.accessToken);
  if (effectiveExpiry !== null) {
    window.localStorage.setItem(LIVE_EXPIRES_AT_KEY, String(effectiveExpiry));
  } else {
    window.localStorage.removeItem(LIVE_EXPIRES_AT_KEY);
  }
}

export function getStoredRoleHint(): "recruiter" | "candidate" | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(LIVE_ROLE_HINT_KEY);
  return raw === "recruiter" || raw === "candidate" ? raw : null;
}

export function setStoredRoleHint(role: "recruiter" | "candidate"): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LIVE_ROLE_HINT_KEY, role);
}

export function clearLiveSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(LIVE_TOKEN_KEY);
  window.localStorage.removeItem(LIVE_REFRESH_TOKEN_KEY);
  window.localStorage.removeItem(LIVE_EXPIRES_AT_KEY);
  window.localStorage.removeItem(LIVE_ROLE_HINT_KEY);
}

export function isTokenExpiringSoon(
  expiresAtSeconds: number | null,
  bufferSeconds = DEFAULT_REFRESH_BUFFER_SECONDS,
): boolean {
  if (expiresAtSeconds === null) return false;
  return expiresAtSeconds - bufferSeconds <= Math.floor(Date.now() / 1000);
}

export function getNextRefreshDelayMs(
  bufferSeconds = DEFAULT_REFRESH_BUFFER_SECONDS,
): number | null {
  const session = getStoredLiveSession();
  if (!session || session.expiresAt === null || !session.refreshToken) {
    return null;
  }
  const msUntilRefresh =
    (session.expiresAt - bufferSeconds - Math.floor(Date.now() / 1000)) * 1000;
  return Math.max(15_000, Math.min(msUntilRefresh, 30 * 60_000));
}

export function isExpiredAuthError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err ?? "")).toLowerCase();
  return (
    msg.includes("session expired") ||
    msg.includes("bad_jwt") ||
    msg.includes("jwt expired") ||
    msg.includes("token is expired") ||
    msg.includes("(401)")
  );
}

export async function refreshSupabaseSession(
  refreshToken: string,
): Promise<
  | { ok: true; session: LiveSession }
  | { ok: false; status: number; error: string; permanent: boolean }
> {
  const cleanRefresh = refreshToken.trim();
  if (!cleanRefresh) {
    return {
      ok: false,
      status: 400,
      error: "Missing refresh token.",
      permanent: true,
    };
  }

  const res = getSupabaseConfig();
  if (!res.ok) {
    return {
      ok: false,
      status: 0,
      error: `Supabase Auth config missing: ${res.missing.join(", ")}`,
      permanent: false,
    };
  }

  try {
    const response = await fetch(
      `${res.config.url}/auth/v1/token?grant_type=refresh_token`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: res.config.anonKey,
        },
        body: JSON.stringify({ refresh_token: cleanRefresh }),
        cache: "no-store",
      },
    );

    if (!response.ok) {
      const body = await response.text();
      const permanent =
        response.status === 400 ||
        response.status === 401 ||
        response.status === 403;
      return {
        ok: false,
        status: response.status,
        error: `Session refresh failed (${response.status}): ${body}`,
        permanent,
      };
    }

    const data = (await response.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_at?: number;
      expires_in?: number;
    };

    if (!data.access_token) {
      return {
        ok: false,
        status: 500,
        error: "Session refresh response missing access_token.",
        permanent: false,
      };
    }

    const expiresAt =
      typeof data.expires_at === "number" && Number.isFinite(data.expires_at)
        ? Math.floor(data.expires_at)
        : typeof data.expires_in === "number" && Number.isFinite(data.expires_in)
          ? Math.floor(Date.now() / 1000) + Math.floor(data.expires_in)
          : decodeJwtExpirySeconds(data.access_token);

    return {
      ok: true,
      session: {
        accessToken: data.access_token,
        refreshToken: data.refresh_token ?? cleanRefresh,
        expiresAt,
      },
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : "Network error refreshing session.",
      permanent: false,
    };
  }
}

let activeRefreshPromise: Promise<string | null> | null = null;

/**
 * Returns a valid Supabase JWT, silently refreshing via `refresh_token` when
 * expiring soon (default: 120s buffer). Deduplicates concurrent calls so
 * single-use rotated refresh tokens are never consumed twice.
 */
export async function ensureFreshAccessToken(options?: {
  force?: boolean;
  bufferSeconds?: number;
}): Promise<string | null> {
  const session = getStoredLiveSession();
  if (!session) return null;

  const bufferSeconds = options?.bufferSeconds ?? DEFAULT_REFRESH_BUFFER_SECONDS;
  const force = Boolean(options?.force);

  if (!force && !isTokenExpiringSoon(session.expiresAt, bufferSeconds)) {
    return session.accessToken;
  }

  if (!session.refreshToken) {
    if (!force && !isTokenExpiringSoon(session.expiresAt, 0)) {
      return session.accessToken;
    }
    clearLiveSession();
    return null;
  }

  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  const refreshTokenUsed = session.refreshToken;
  activeRefreshPromise = (async () => {
    const refreshed = await refreshSupabaseSession(refreshTokenUsed);
    if (refreshed.ok) {
      storeLiveSession(refreshed.session);
      return refreshed.session.accessToken;
    }

    if (refreshed.permanent) {
      // Another tab may have already rotated the token while we were in flight.
      const latest = getStoredLiveSession();
      if (latest?.refreshToken && latest.refreshToken !== refreshTokenUsed) {
        return latest.accessToken;
      }
      clearLiveSession();
      return null;
    }

    // Transient failure: preserve session and keep using the token until true expiry.
    if (!force && !isTokenExpiringSoon(session.expiresAt, 0)) {
      return session.accessToken;
    }
    return null;
  })().finally(() => {
    activeRefreshPromise = null;
  });

  return activeRefreshPromise;
}

export function buildGoogleOAuthUrl(
  baseUrl: string,
  redirectTo: string,
): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const params = new URLSearchParams({
    provider: "google",
    redirect_to: redirectTo,
  });
  return `${cleanBase}/auth/v1/authorize?${params.toString()}`;
}

export function getGoogleOAuthUrl(redirectTo: string): string {
  const res = getSupabaseConfig();
  if (!res.ok) {
    throw new Error(
      `Supabase Auth config missing: ${res.missing.join(", ")}`,
    );
  }
  return buildGoogleOAuthUrl(res.config.url, redirectTo);
}

export async function sendMagicLinkOtp(
  email: string,
  redirectTo: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const trimmed = email.trim().toLowerCase();
  if (!trimmed || !trimmed.includes("@")) {
    return { ok: false, error: "Enter a valid email address." };
  }

  const res = getSupabaseConfig();
  if (!res.ok) {
    return {
      ok: false,
      error: `Supabase Auth config missing: ${res.missing.join(", ")}`,
    };
  }

  const response = await fetch(`${res.config.url}/auth/v1/otp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: res.config.anonKey,
    },
    body: JSON.stringify({
      email: trimmed,
      create_user: true,
      email_redirect_to: redirectTo,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    return {
      ok: false,
      error: `Magic link request failed (${response.status}): ${body}`,
    };
  }

  return { ok: true };
}

export async function getAuthenticatedUser(
  accessToken: string,
): Promise<AuthenticatedUser | null> {
  if (!accessToken.trim()) return null;

  const res = getSupabaseConfig();
  if (!res.ok) {
    throw new Error(
      `Supabase Auth config missing: ${res.missing.join(", ")}`,
    );
  }

  const response = await fetch(`${res.config.url}/auth/v1/user`, {
    headers: {
      apikey: res.config.anonKey,
      Authorization: `Bearer ${accessToken}`,
    },
    cache: "no-store",
  });

  if (!response.ok) return null;
  const user = (await response.json()) as AuthenticatedUser;
  return user?.id ? user : null;
}

export async function getRecruiterByAuthToken(accessToken: string): Promise<{
  id: string;
  agencyId: string;
  fullName: string;
  email: string;
  role: string;
} | null> {
  const res = getSupabaseConfig();
  if (!res.ok) return null;

  const user = await getAuthenticatedUser(accessToken);
  if (!user) return null;

  const query = new URLSearchParams({
    auth_user_id: `eq.${user.id}`,
    active: "eq.true",
    select: "id,agency_id,full_name,email,role",
    limit: "1",
  });

  const response = await fetch(
    `${res.config.url}/rest/v1/recruiters?${query.toString()}`,
    {
      headers: {
        apikey: res.config.anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    },
  );

  if (!response.ok) return null;
  const rows = (await response.json()) as {
    id: string;
    agency_id: string;
    full_name: string;
    email: string;
    role: string;
  }[];

  const row = rows[0];
  if (!row) return null;

  return {
    id: row.id,
    agencyId: row.agency_id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
  };
}
