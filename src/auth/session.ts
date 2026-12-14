import type { AuthenticatedPrincipal, UserRole } from "../types/timetable";

/**
 * A signed-in session. The server issued `token` and recorded the login in
 * USER_SESSION; the browser only keeps the token and a copy of the profile.
 * Passwords are never stored.
 */
export type AppSession = {
  /** USER_SESSION.session_id */
  id: string;
  token: string;
  principal: AuthenticatedPrincipal;
  /** ISO time when the server will refuse the token. */
  expiresAt: string;
  remembered: boolean;
};

export const SESSION_STORAGE_KEY = "fc-utm-timetable-session";
/** Remembered UTM ID for the "Remember me" option (no password). */
export const REMEMBERED_ID_KEY = "fc-utm-timetable-remembered-id";

type SessionStores = { persistent?: Storage; tab?: Storage };

function browserStores(): SessionStores {
  if (typeof window === "undefined") return {};
  try {
    return { persistent: window.localStorage, tab: window.sessionStorage };
  } catch {
    // Storage can be unavailable (private browsing, blocked cookies).
    return {};
  }
}

/**
 * "Remember me" keeps the session in localStorage (survives closing the
 * browser, up to the server's 7-day limit); otherwise it lives in this tab only.
 */
export function saveSession(session: AppSession, stores: SessionStores = browserStores()) {
  clearSession(stores);
  const target = session.remembered ? stores.persistent : stores.tab;
  try {
    target?.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Quota or privacy errors only mean the session will not survive a reload.
  }
}

export function clearSession(stores: SessionStores = browserStores()) {
  for (const store of [stores.persistent, stores.tab]) {
    try {
      store?.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Nothing to clear.
    }
  }
}

function isRole(value: unknown): value is UserRole {
  return value === "student" || value === "lecturer" || value === "admin";
}

function isSession(value: unknown): value is AppSession {
  const s = value as Partial<AppSession> | null;
  return (
    !!s &&
    typeof s.id === "string" &&
    typeof s.token === "string" &&
    s.token.length >= 20 &&
    typeof s.expiresAt === "string" &&
    !!s.principal &&
    typeof s.principal.id === "string" &&
    typeof s.principal.displayName === "string" &&
    isRole(s.principal.role)
  );
}

/**
 * Reads a stored session. Malformed or already-expired data is discarded. The
 * caller must still confirm it with GET /api/auth/me, because the server may
 * have ended the session (logout elsewhere, expiry, database reset).
 */
export function loadSession(stores: SessionStores = browserStores(), now = Date.now()): AppSession | null {
  for (const store of [stores.tab, stores.persistent]) {
    let raw: string | null = null;
    try {
      raw = store?.getItem(SESSION_STORAGE_KEY) ?? null;
    } catch {
      raw = null;
    }
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isSession(parsed) && new Date(parsed.expiresAt).getTime() > now) return parsed;
    } catch {
      // Fall through and discard malformed data.
    }
    try {
      store?.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore.
    }
  }
  return null;
}

export function loadRememberedId(stores: SessionStores = browserStores()): string {
  try {
    return stores.persistent?.getItem(REMEMBERED_ID_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveRememberedId(utmId: string | null, stores: SessionStores = browserStores()) {
  try {
    if (utmId) stores.persistent?.setItem(REMEMBERED_ID_KEY, utmId);
    else stores.persistent?.removeItem(REMEMBERED_ID_KEY);
  } catch {
    // Ignore storage errors.
  }
}
