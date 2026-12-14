import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError, ajaxGetCurrentUser, configureApiClient } from "../controllers/apiClient";
import { signOut } from "../controllers/authController";
import { clearDataCache } from "../controllers/dataController";
import { toPrincipal } from "../controllers/mappers";
import type { AuthenticatedPrincipal } from "../types/timetable";
import { clearSession, loadSession, saveSession, type AppSession } from "./session";

/** checking: a stored token is being confirmed with GET /api/auth/me. */
export type SessionStatus = "checking" | "anonymous" | "authenticated";

type SessionContextValue = {
  status: SessionStatus;
  session: AppSession | null;
  /** Shown on the login page, e.g. after the server rejected a stored session. */
  notice: string;
  startSession: (session: AppSession) => void;
  /** UC09: expires the session on the server, then clears every local copy. */
  endSession: (notice?: string) => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [stored] = useState(() => loadSession());
  const [session, setSession] = useState<AppSession | null>(stored);
  const [status, setStatus] = useState<SessionStatus>(stored ? "checking" : "anonymous");
  const [notice, setNotice] = useState("");
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const dropLocalSession = useCallback((message = "") => {
    clearSession();
    clearDataCache();
    setSession(null);
    setStatus("anonymous");
    setNotice(message);
    // Replace (not push) the history entry, so Back cannot return to a protected screen.
    try {
      window.history.replaceState(null, "", "/");
    } catch {
      // Not available in some test environments.
    }
  }, []);

  useEffect(() => {
    configureApiClient({
      getToken: () => sessionRef.current?.token ?? null,
      onUnauthenticated: () => dropLocalSession("Your session has ended. Please sign in again."),
    });
  }, [dropLocalSession]);

  // On load, confirm a stored token with the server before showing any data.
  useEffect(() => {
    if (!stored) return;
    let active = true;
    ajaxGetCurrentUser(stored.token)
      .then((me) => {
        if (!active) return;
        const refreshed = { ...stored, principal: toPrincipal(me.user), expiresAt: me.expiresAt };
        saveSession(refreshed);
        setSession(refreshed);
        setStatus("authenticated");
      })
      .catch((err: unknown) => {
        if (!active) return;
        const offline = err instanceof ApiError && err.isNetworkError;
        dropLocalSession(offline ? "The timetable server could not be reached. Check your connection and sign in again." : "");
      });
    return () => {
      active = false;
    };
  }, [dropLocalSession, stored]);

  const startSession = useCallback((next: AppSession) => {
    clearDataCache();
    saveSession(next);
    setSession(next);
    setNotice("");
    setStatus("authenticated");
  }, []);

  const endSession = useCallback(
    async (message = "") => {
      const current = sessionRef.current;
      dropLocalSession(message);
      await signOut(current);
    },
    [dropLocalSession],
  );

  const value = useMemo(
    () => ({ status, session: status === "authenticated" ? session : null, notice, startSession, endSession }),
    [endSession, notice, session, startSession, status],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSessionContext() {
  const context = useContext(SessionContext);
  if (!context) throw new Error("useSessionContext must be used within SessionProvider.");
  return context;
}

/** For screens that are only rendered while signed in. */
export function useActiveSession(): {
  session: AppSession;
  principal: AuthenticatedPrincipal;
  endSession: (notice?: string) => Promise<void>;
} {
  const { session, endSession } = useSessionContext();
  if (!session) throw new Error("useActiveSession requires an authenticated session.");
  return { session, principal: session.principal, endSession };
}
