import type { SqlClient } from "../db/client.js";
import type { LecturerSummary, PersonSummary, Role, UserProfile } from "../types.js";
import type { Term } from "./timetableRepository.js";

export interface UserRow {
  user_id: string;
  matric_or_staff_no: string;
  password_hash: string;
  full_name: string;
  email: string;
  role: Role;
  faculty_code: string;
}

/** Password hash given to accounts created by a TTMS sign-in. It never verifies locally. */
export const EXTERNAL_LOGIN_PASSWORD_HASH = "!ttms-login";

export class UserRepository {
  constructor(private readonly db: SqlClient) {}

  async findByUtmId(utmId: string): Promise<UserRow | undefined> {
    const rows = await this.db.query<UserRow>('SELECT * FROM "USER" WHERE UPPER(matric_or_staff_no) = UPPER($1)', [
      utmId.trim(),
    ]);
    return rows[0];
  }

  async findById(userId: string): Promise<UserRow | undefined> {
    const rows = await this.db.query<UserRow>('SELECT * FROM "USER" WHERE user_id = $1', [userId]);
    return rows[0];
  }

  /** Creates or refreshes the local USER row for someone who signed in through TTMS. */
  async upsertExternalUser(input: {
    utmId: string;
    fullName: string | null;
    role: Role;
    userId?: string;
    email?: string | null;
  }): Promise<UserRow> {
    const utmId = input.utmId.trim().toUpperCase();
    const existing = await this.findByUtmId(utmId);
    if (existing) {
      // TTMS is the source of truth for names, e-mail and role of TTMS accounts.
      await this.db.execute('UPDATE "USER" SET full_name = $1, email = $2, role = $3, password_hash = $4 WHERE user_id = $5', [
        (input.fullName ?? existing.full_name).slice(0, 100),
        (input.email ?? existing.email ?? "").slice(0, 100),
        input.role,
        EXTERNAL_LOGIN_PASSWORD_HASH,
        existing.user_id,
      ]);
      return (await this.findById(existing.user_id))!;
    }
    const userId = (input.userId ?? utmId).slice(0, 20);
    await this.db.execute(
      `INSERT INTO "USER" (user_id, matric_or_staff_no, password_hash, full_name, email, role, faculty_code)
       VALUES ($1, $2, $3, $4, $5, $6, 'FC')
       ON CONFLICT (user_id) DO NOTHING`,
      [userId, utmId.slice(0, 20), EXTERNAL_LOGIN_PASSWORD_HASH, (input.fullName ?? utmId).slice(0, 100), (input.email ?? "").slice(0, 100), input.role],
    );
    return (await this.findById(userId))!;
  }

  /** UC11 directory search (see listPeople). */
  people(roles: Role[], search: string, ttmsAccountsOnly = false): Promise<PersonSummary[]> {
    return listPeople(this.db, roles, search, 50, ttmsAccountsOnly);
  }

  /** Lecturers who teach at least one section in the term (for Administrator filters). */
  async listLecturers(term: Term): Promise<LecturerSummary[]> {
    const rows = await this.db.query<{ user_id: string; full_name: string }>(
      `SELECT DISTINCT u.user_id, u.full_name
         FROM "USER" u
         JOIN COURSE_SECTION cs ON cs.lecturer_id = u.user_id
        WHERE cs.academic_session = $1 AND cs.semester = $2
        ORDER BY u.full_name`,
      [term.academicSession, term.semester],
    );
    return rows.map((r) => ({ lecturerId: r.user_id, fullName: r.full_name }));
  }
}

/** UC11 directory: people of the given roles whose name or UTM ID contains the search text. */
export async function listPeople(
  db: SqlClient,
  roles: Role[],
  search: string,
  limit = 50,
  ttmsAccountsOnly = false,
): Promise<PersonSummary[]> {
  const params: unknown[] = [];
  const placeholders = roles.map((r) => {
    params.push(r);
    return `$${params.length}`;
  });
  let where = `role IN (${placeholders.join(", ")})`;
  if (ttmsAccountsOnly) {
    params.push(EXTERNAL_LOGIN_PASSWORD_HASH);
    where += ` AND password_hash = $${params.length}`;
  }
  const text = search.trim();
  if (text) {
    params.push(`%${text.toUpperCase()}%`);
    where += ` AND (UPPER(full_name) LIKE $${params.length} OR UPPER(matric_or_staff_no) LIKE $${params.length})`;
  }
  const rows = await db.query<{ user_id: string; matric_or_staff_no: string; full_name: string; role: Role }>(
    `SELECT user_id, matric_or_staff_no, full_name, role FROM "USER"
      WHERE ${where}
      ORDER BY CASE role WHEN 'Lecturer' THEN 1 ELSE 2 END, full_name
      LIMIT ${Math.max(1, Math.min(limit, 200))}`,
    params,
  );
  return rows.map(toPerson);
}

export function toPerson(row: Pick<UserRow, "user_id" | "matric_or_staff_no" | "full_name" | "role">): PersonSummary {
  return { userId: row.user_id, utmId: row.matric_or_staff_no, fullName: row.full_name, role: row.role };
}

export function toProfile(row: UserRow): UserProfile {
  return {
    userId: row.user_id,
    utmId: row.matric_or_staff_no,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    facultyCode: row.faculty_code,
  };
}
