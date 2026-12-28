/**
 * Stage B Supabase Auth helpers (REST API — zero extra SDK dependencies).
 * Used behind `DATA_SOURCE=supabase` for Recruiter & Candidate sign-in.
 */
import { getSupabaseConfig } from "./env";

export interface AuthenticatedUser {
  id: string;
  email?: string;
  role?: string;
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
