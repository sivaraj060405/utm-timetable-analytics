import type { AppConfig } from "../config.js";
import { fromSqlDateTime } from "../db/time.js";
import { HttpError } from "../middleware/errors.js";
import type { SessionRepository } from "../repositories/sessionRepository.js";
import { toProfile, type UserRepository, type UserRow } from "../repositories/userRepository.js";
import { DUMMY_PASSWORD_HASH, verifyPassword } from "../security/password.js";
import { generateToken, hashToken, newSessionId } from "../security/tokens.js";
import type { LoginResult, Role, UserProfile } from "../types.js";
import { TtmsError, type TtmsAccount, type TtmsClient } from "./ttmsProxy.js";

/** The role is never chosen by the user: it comes from the account (USER.role). */
export interface LoginInput {
  utmId: string;
  password: string;
  rememberMe: boolean;
}

export interface AuthContext {
  user: UserProfile;
  sessionId: string;
  expiresAt: string;
}

/** TTMS account types: "Pelajar FSKSM" = student, "Pensyarah" = lecturer. Anything else is refused. */
export function roleFromTtms(description: string): Role | null {
  if (/pelajar/i.test(description)) return "Student";
  if (/pensyarah/i.test(description)) return "Lecturer";
  return null;
}
const INVALID_CREDENTIALS = "Invalid UTM ID or password.";

/**
 * UC01 and UC09. In database mode credentials are checked against USER;
 * in ttms mode students and lecturers are checked by the TTMS authentication
 * entity and the Administrator against USER. Both create a USER_SESSION row.
 */
export class AuthService {
  /** TTMS session IDs stay in server memory only; they are never sent to the browser. */
  private readonly upstreamSessions = new Map<string, { ttmsSessionId: string; adminSessionId: string | null }>();

  constructor(
    private readonly config: AppConfig,
    private readonly users: UserRepository,
    private readonly sessions: SessionRepository,
    private readonly ttms: TtmsClient | null,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async login(input: LoginInput): Promise<LoginResult> {
    const useTtms = this.config.dataSource === "ttms";
    const user = useTtms ? await this.loginWithTtms(input) : await this.loginWithDatabase(input);

    const token = generateToken();
    const sessionId = newSessionId();
    const loginAt = this.now();
    const ttlMs = input.rememberMe
      ? this.config.rememberMeTtlDays * 24 * 60 * 60 * 1000
      : this.config.sessionTtlMinutes * 60 * 1000;
    const expiresAt = new Date(loginAt.getTime() + ttlMs);
    // Whole seconds, because DATETIME columns store no milliseconds.
    expiresAt.setUTCMilliseconds(0);

    await this.sessions.create({
      sessionId,
      userId: user.user_id,
      authTokenHash: hashToken(token, this.config.sessionSecret),
      loginAt,
      expiresAt,
    });

    return {
      token,
      sessionId,
      expiresAt: expiresAt.toISOString(),
      user: toProfile(user),
      authSource: useTtms ? "ttms" : "database",
    };
  }

  private async loginWithDatabase(input: LoginInput): Promise<UserRow> {
    const user = await this.users.findByUtmId(input.utmId);
    // Always run a hash comparison so unknown IDs take as long as wrong passwords.
    const passwordOk = verifyPassword(input.password, user?.password_hash ?? DUMMY_PASSWORD_HASH);
    if (!user || !passwordOk) throw new HttpError(401, "INVALID_CREDENTIALS", INVALID_CREDENTIALS);
    return user;
  }

  /**
   * DATA_SOURCE=ttms. Students and lecturers sign in with their UTM TTMS
   * account; the role comes from the account type TTMS returns ("Pelajar ..."
   * or "Pensyarah"), never from the user. The Academic Office Administrator
   * keeps a local account in USER (role Admin) and is checked locally.
   */
  private async loginWithTtms(input: LoginInput): Promise<UserRow> {
    const existing = await this.users.findByUtmId(input.utmId);
    if (existing?.role === "Admin") return this.loginWithDatabase(input);
    if (!this.ttms) throw new HttpError(503, "TTMS_UNAVAILABLE", "TTMS sign-in is not configured on this server.");

    let account: TtmsAccount | null;
    try {
      account = await this.ttms.authenticate(input.utmId, input.password);
    } catch (err) {
      if (err instanceof TtmsError) throw new HttpError(502, "TTMS_UNAVAILABLE", "UTM TTMS could not be reached. Please try again.");
      throw err;
    }
    if (!account) throw new HttpError(401, "INVALID_CREDENTIALS", INVALID_CREDENTIALS);

    const role = roleFromTtms(account.description);
    if (!role) {
      throw new HttpError(403, "NOT_ALLOWED", "Only Faculty of Computing students and lecturers can sign in with a TTMS account.");
    }
    const loginName = (account.loginName || input.utmId).trim().toUpperCase();
    const userId = role === "Lecturer" && account.staffNo && /^\d+$/.test(account.staffNo) ? `L${account.staffNo}` : loginName;
    const user = await this.users.upsertExternalUser({
      utmId: loginName,
      userId,
      fullName: account.fullName,
      email: account.email,
      role,
    });
    // The TTMS session ID stays in server memory only; it is never sent to the browser.
    this.upstreamSessions.set(user.user_id, { ttmsSessionId: account.sessionId, adminSessionId: null });
    return user;
  }

  /** Resolves a bearer token to its user. Expired sessions are marked Expired. */
  async authenticate(token: string): Promise<AuthContext> {
    const found = await this.sessions.findByTokenHash(hashToken(token, this.config.sessionSecret));
    if (!found) throw new HttpError(401, "UNAUTHENTICATED", "Please sign in to continue.");
    const { session, user } = found;
    if (session.session_status !== "Active") {
      throw new HttpError(401, "SESSION_EXPIRED", "Your session has ended. Please sign in again.");
    }
    const expiresAt = fromSqlDateTime(session.expiry_timestamp);
    if (expiresAt.getTime() <= this.now().getTime()) {
      await this.sessions.markExpired(session.session_id);
      throw new HttpError(401, "SESSION_EXPIRED", "Your session has expired. Please sign in again.");
    }
    return { user: toProfile(user), sessionId: session.session_id, expiresAt: expiresAt.toISOString() };
  }

  /** UC09: marks the session Expired so the token can never be used again. */
  async logout(context: AuthContext): Promise<void> {
    await this.sessions.markExpired(context.sessionId);
    this.upstreamSessions.delete(context.user.userId);
  }

  expireOverdueSessions(): Promise<number> {
    return this.sessions.expireOverdue(this.now());
  }
}
