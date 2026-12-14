import type { AppConfig } from "../config.js";
import { fromSqlDateTime } from "../db/time.js";
import { HttpError } from "../middleware/errors.js";
import type { SessionRepository } from "../repositories/sessionRepository.js";
import { toProfile, type UserRepository, type UserRow } from "../repositories/userRepository.js";
import { DUMMY_PASSWORD_HASH, verifyPassword } from "../security/password.js";
import { generateToken, hashToken, newSessionId } from "../security/tokens.js";
import type { LoginResult, Role, UserProfile } from "../types.js";
import { TtmsError, type TtmsClient } from "./ttmsProxy.js";

export interface LoginInput {
  role: Role;
  utmId: string;
  password: string;
  rememberMe: boolean;
}

export interface AuthContext {
  user: UserProfile;
  sessionId: string;
  expiresAt: string;
}

const ROLE_LABEL: Record<Role, string> = { Student: "Student", Lecturer: "Lecturer", Admin: "Administrator" };
export const NOT_ADMIN_MESSAGE = "This account does not have Administrator access.";
const INVALID_CREDENTIALS = "Invalid UTM ID or password.";

/**
 * UC01 and UC09. In database mode credentials are checked against USER;
 * in ttms mode against the TTMS authentication entity, plus auth-admin.php
 * for the Administrator role. Both create a real USER_SESSION row.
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
    this.checkRole(input.role, user.role);
    return user;
  }

  private async loginWithTtms(input: LoginInput): Promise<UserRow> {
    if (!this.ttms) throw new HttpError(503, "TTMS_UNAVAILABLE", "TTMS sign-in is not configured on this server.");
    let result: Awaited<ReturnType<TtmsClient["authenticate"]>>;
    try {
      result = await this.ttms.authenticate(input.utmId, input.password);
    } catch (err) {
      if (err instanceof TtmsError) throw new HttpError(502, "TTMS_UNAVAILABLE", "UTM TTMS could not be reached. Please try again.");
      throw err;
    }
    if (!result) throw new HttpError(401, "INVALID_CREDENTIALS", INVALID_CREDENTIALS);

    let adminSessionId: string | null = null;
    if (input.role === "Admin") {
      try {
        adminSessionId = await this.ttms.adminSession(result.sessionId);
      } catch (err) {
        if (err instanceof TtmsError) throw new HttpError(502, "TTMS_UNAVAILABLE", "UTM TTMS could not be reached. Please try again.");
        throw err;
      }
      if (!adminSessionId) throw new HttpError(403, "NOT_ADMIN", NOT_ADMIN_MESSAGE);
    }

    // TTMS does not say whether an account is a student or a lecturer, so the
    // selected role is kept (Admin is proven by auth-admin.php above). An
    // existing local account keeps its stored role.
    const existing = await this.users.findByUtmId(input.utmId);
    if (existing) this.checkRole(input.role, existing.role);
    const user = await this.users.upsertExternalUser({ utmId: input.utmId, fullName: result.fullName, role: input.role });
    this.upstreamSessions.set(user.user_id, { ttmsSessionId: result.sessionId, adminSessionId });
    return user;
  }

  private checkRole(selected: Role, actual: Role): void {
    if (selected === actual) return;
    if (selected === "Admin") throw new HttpError(403, "NOT_ADMIN", NOT_ADMIN_MESSAGE);
    throw new HttpError(
      403,
      "ROLE_MISMATCH",
      `This account is registered as a ${ROLE_LABEL[actual]}. Choose "${ROLE_LABEL[actual]}" to sign in.`,
    );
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
