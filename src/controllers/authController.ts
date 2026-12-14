/**
 * :SPA Controller for UC01 (sign-in) and UC09 (logout), as in sequence diagrams 5.1, 5.4 and 5.7.
 */
import type { AppSession } from "../auth/session";
import type { UserRole } from "../types/timetable";
import { ApiError, ajaxAuthenticate, ajaxLogout } from "./apiClient";
import { roleToApi, toPrincipal } from "./mappers";

export type LoginFieldErrors = { identifier?: string; password?: string };

/** UC01 step 3: both fields must be filled before any request is sent. */
export function validateNonEmptyFields(utmId: string, password: string): LoginFieldErrors {
  const errors: LoginFieldErrors = {};
  if (!utmId.trim()) errors.identifier = "Enter your UTM ID.";
  if (!password) errors.password = "Enter your password.";
  return errors;
}

export type LoginOutcome =
  | { ok: true; session: AppSession }
  | { ok: false; message: string; kind: "credentials" | "role" | "network" | "server" | "blocked" };

/** UC01 steps 4-5: the server checks the credentials (and Administrator access) and creates USER_SESSION. */
export async function signIn(input: {
  role: UserRole;
  utmId: string;
  password: string;
  rememberMe: boolean;
}): Promise<LoginOutcome> {
  try {
    const result = await ajaxAuthenticate({
      role: roleToApi(input.role),
      utmId: input.utmId.trim(),
      password: input.password,
      rememberMe: input.rememberMe,
    });
    return {
      ok: true,
      session: {
        id: result.sessionId,
        token: result.token,
        principal: toPrincipal(result.user),
        expiresAt: result.expiresAt,
        remembered: input.rememberMe,
      },
    };
  } catch (err) {
    if (!(err instanceof ApiError)) return { ok: false, kind: "server", message: "Sign-in failed. Please try again." };
    if (err.isNetworkError) return { ok: false, kind: "network", message: err.message };
    if (err.status === 401 || err.status === 400) return { ok: false, kind: "credentials", message: err.message };
    if (err.status === 403) return { ok: false, kind: "role", message: err.message };
    if (err.status === 429) return { ok: false, kind: "blocked", message: err.message };
    return { ok: false, kind: "server", message: err.message };
  }
}

/** UC09: ask the server to mark the session Expired. Local data is cleared even if this fails. */
export async function signOut(session: AppSession | null): Promise<void> {
  if (!session) return;
  try {
    await ajaxLogout(session.token);
  } catch {
    // Already expired or offline: the token is discarded locally either way.
  }
}
