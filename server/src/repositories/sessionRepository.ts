import type { SqlClient } from "../db/client.js";
import { toSqlDateTime } from "../db/time.js";
import type { UserRow } from "./userRepository.js";

export interface SessionRow {
  session_id: string;
  user_id: string;
  auth_token: string;
  login_timestamp: string;
  expiry_timestamp: string;
  session_status: "Active" | "Expired";
}

export class SessionRepository {
  constructor(private readonly db: SqlClient) {}

  async create(input: { sessionId: string; userId: string; authTokenHash: string; loginAt: Date; expiresAt: Date }): Promise<void> {
    await this.db.execute(
      `INSERT INTO USER_SESSION (session_id, user_id, auth_token, login_timestamp, expiry_timestamp, session_status)
       VALUES ($1, $2, $3, $4, $5, 'Active')`,
      [input.sessionId, input.userId, input.authTokenHash, toSqlDateTime(input.loginAt), toSqlDateTime(input.expiresAt)],
    );
  }

  async findByTokenHash(authTokenHash: string): Promise<{ session: SessionRow; user: UserRow } | undefined> {
    const sessions = await this.db.query<SessionRow>("SELECT * FROM USER_SESSION WHERE auth_token = $1", [authTokenHash]);
    const session = sessions[0];
    if (!session) return undefined;
    const users = await this.db.query<UserRow>('SELECT * FROM "USER" WHERE user_id = $1', [session.user_id]);
    return users[0] ? { session, user: users[0] } : undefined;
  }

  async markExpired(sessionId: string): Promise<void> {
    await this.db.execute("UPDATE USER_SESSION SET session_status = 'Expired' WHERE session_id = $1", [sessionId]);
  }

  /** Marks every Active session whose expiry time has passed as Expired. Returns how many changed. */
  async expireOverdue(now: Date): Promise<number> {
    return this.db.execute(
      "UPDATE USER_SESSION SET session_status = 'Expired' WHERE session_status = 'Active' AND expiry_timestamp <= $1",
      [toSqlDateTime(now)],
    );
  }
}
