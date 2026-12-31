import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearLiveSession,
  decodeJwtExpirySeconds,
  ensureFreshAccessToken,
  getStoredLiveSession,
  isExpiredAuthError,
  isTokenExpiringSoon,
  LIVE_EXPIRES_AT_KEY,
  LIVE_REFRESH_TOKEN_KEY,
  LIVE_TOKEN_KEY,
  parseSupabaseAuthHash,
  refreshSupabaseSession,
  storeLiveSession,
} from "@/lib/data/supabase/auth";

function makeJwt(expSeconds: number): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
    "base64url",
  );
  const payload = Buffer.from(JSON.stringify({ sub: "user-1", exp: expSeconds })).toString(
    "base64url",
  );
  return `${header}.${payload}.sig`;
}

function installFakeWindow() {
  const store = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
  vi.stubGlobal("window", { localStorage });
  return { store, localStorage };
}

describe("Phase 20 — Supabase refresh_token session manager", () => {
  const origUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const origKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  beforeEach(() => {
    installFakeWindow();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://demo.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "sb-anon-demo";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    if (origUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = origUrl;
    if (origKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = origKey;
  });

  it("decodes JWT expiry and rejects malformed tokens", () => {
    const exp = 1_900_000_000;
    expect(decodeJwtExpirySeconds(makeJwt(exp))).toBe(exp);
    expect(decodeJwtExpirySeconds("not-a-jwt")).toBeNull();
    expect(decodeJwtExpirySeconds("a.!!!.c")).toBeNull();
  });

  it("parses Supabase auth hash with expires_at, expires_in, or JWT exp fallback", () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const jwt = makeJwt(nowSec + 2400);

    const full = parseSupabaseAuthHash(
      `#access_token=${jwt}&refresh_token=rt-1&expires_at=${nowSec + 3600}`,
    );
    expect(full).toEqual({
      accessToken: jwt,
      refreshToken: "rt-1",
      expiresAt: nowSec + 3600,
      errorDescription: null,
    });

    const fromExpiresIn = parseSupabaseAuthHash(
      `#access_token=${jwt}&refresh_token=rt-2&expires_in=1800`,
    );
    expect(fromExpiresIn.refreshToken).toBe("rt-2");
    expect(fromExpiresIn.expiresAt).toBeGreaterThanOrEqual(nowSec + 1798);
    expect(fromExpiresIn.expiresAt).toBeLessThanOrEqual(nowSec + 1802);

    const fromJwt = parseSupabaseAuthHash(`#access_token=${jwt}`);
    expect(fromJwt.expiresAt).toBe(nowSec + 2400);
    expect(fromJwt.refreshToken).toBeNull();

    const errHash = parseSupabaseAuthHash("#error_description=Link+expired");
    expect(errHash.errorDescription).toBe("Link expired");
    expect(errHash.accessToken).toBeNull();
  });

  it("stores, reads, and clears all three session keys cleanly", () => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const jwt = makeJwt(exp);
    storeLiveSession({ accessToken: jwt, refreshToken: "rt-init", expiresAt: exp });
    expect(window.localStorage.getItem(LIVE_TOKEN_KEY)).toBe(jwt);
    expect(window.localStorage.getItem(LIVE_REFRESH_TOKEN_KEY)).toBe("rt-init");
    expect(window.localStorage.getItem(LIVE_EXPIRES_AT_KEY)).toBe(String(exp));
    expect(getStoredLiveSession()).toEqual({
      accessToken: jwt,
      refreshToken: "rt-init",
      expiresAt: exp,
    });

    // Storing a new token without refreshToken removes the old refresh token
    storeLiveSession({ accessToken: jwt, refreshToken: null });
    expect(window.localStorage.getItem(LIVE_REFRESH_TOKEN_KEY)).toBeNull();

    clearLiveSession();
    expect(getStoredLiveSession()).toBeNull();
    expect(window.localStorage.getItem(LIVE_TOKEN_KEY)).toBeNull();
    expect(window.localStorage.getItem(LIVE_EXPIRES_AT_KEY)).toBeNull();
  });

  it("detects expiring tokens and expired auth errors", () => {
    const nowSec = Math.floor(Date.now() / 1000);
    expect(isTokenExpiringSoon(nowSec + 300, 120)).toBe(false);
    expect(isTokenExpiringSoon(nowSec + 60, 120)).toBe(true);
    expect(isTokenExpiringSoon(null, 120)).toBe(false);

    expect(isExpiredAuthError(new Error("Session expired. Please sign in again."))).toBe(true);
    expect(isExpiredAuthError(new Error("Supabase GET jobs failed (403): bad_jwt"))).toBe(true);
    expect(isExpiredAuthError(new Error("JWT expired"))).toBe(true);
    expect(isExpiredAuthError(new Error("Request failed (401)"))).toBe(true);
    expect(isExpiredAuthError(new Error("Network timeout"))).toBe(false);
  });

  it("refreshes a session via /auth/v1/token and rotates the refresh token", async () => {
    const nextExp = Math.floor(Date.now() / 1000) + 3600;
    const nextJwt = makeJwt(nextExp);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: nextJwt,
          refresh_token: "rt-rotated",
          expires_at: nextExp,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await refreshSupabaseSession("rt-old");
    expect(res).toEqual({
      ok: true,
      session: {
        accessToken: nextJwt,
        refreshToken: "rt-rotated",
        expiresAt: nextExp,
      },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://demo.supabase.co/auth/v1/token?grant_type=refresh_token",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ refresh_token: "rt-old" }),
      }),
    );
  });

  it("returns fresh token without calling fetch when not expiring soon", async () => {
    const exp = Math.floor(Date.now() / 1000) + 3000;
    const jwt = makeJwt(exp);
    storeLiveSession({ accessToken: jwt, refreshToken: "rt-ok", expiresAt: exp });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const token = await ensureFreshAccessToken();
    expect(token).toBe(jwt);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("deduplicates concurrent refresh calls so rotated tokens are used once", async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const oldJwt = makeJwt(nowSec + 10);
    const newJwt = makeJwt(nowSec + 3600);
    storeLiveSession({
      accessToken: oldJwt,
      refreshToken: "rt-single-use",
      expiresAt: nowSec + 10,
    });

    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            access_token: newJwt,
            refresh_token: "rt-next",
            expires_at: nowSec + 3600,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const [t1, t2, t3] = await Promise.all([
      ensureFreshAccessToken(),
      ensureFreshAccessToken(),
      ensureFreshAccessToken(),
    ]);

    expect(t1).toBe(newJwt);
    expect(t2).toBe(newJwt);
    expect(t3).toBe(newJwt);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getStoredLiveSession()).toEqual({
      accessToken: newJwt,
      refreshToken: "rt-next",
      expiresAt: nowSec + 3600,
    });
  });

  it("clears session on permanent 400/401 refresh failure and preserves token on transient 500", async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const soonJwt = makeJwt(nowSec + 30);
    storeLiveSession({
      accessToken: soonJwt,
      refreshToken: "rt-temp",
      expiresAt: nowSec + 30,
    });

    // Transient 500 before hard expiry keeps the still-valid token intact.
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("temporary outage", { status: 500 })),
    );
    expect(await ensureFreshAccessToken()).toBe(soonJwt);
    expect(getStoredLiveSession()?.refreshToken).toBe("rt-temp");

    // Permanent 400 clears the session cleanly.
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("invalid_grant", { status: 400 })),
    );
    expect(await ensureFreshAccessToken()).toBeNull();
    expect(getStoredLiveSession()).toBeNull();
  });

  it("does not clear session if another tab rotated refresh_token while failing", async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const oldJwt = makeJwt(nowSec - 10);
    const tab2Jwt = makeJwt(nowSec + 3600);
    storeLiveSession({
      accessToken: oldJwt,
      refreshToken: "rt-tab1",
      expiresAt: nowSec - 10,
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => {
        storeLiveSession({
          accessToken: tab2Jwt,
          refreshToken: "rt-tab2",
          expiresAt: nowSec + 3600,
        });
        return new Response("already used", { status: 400 });
      }),
    );

    expect(await ensureFreshAccessToken()).toBe(tab2Jwt);
    expect(getStoredLiveSession()?.refreshToken).toBe("rt-tab2");
  });

  it("clears expired session with no refresh_token", async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    storeLiveSession({
      accessToken: makeJwt(nowSec - 5),
      refreshToken: null,
      expiresAt: nowSec - 5,
    });

    expect(await ensureFreshAccessToken()).toBeNull();
    expect(getStoredLiveSession()).toBeNull();
  });
});
