import type { Request } from "express";
import { HttpError } from "../middleware/errors.js";
import type { Term } from "../repositories/timetableRepository.js";
import { DAY_CODES, type DayCode, type Role } from "../types.js";

/** Reads a single string query parameter; repeated or nested values are rejected. */
export function queryString(req: Request, name: string): string | undefined {
  const value = (req.query as Record<string, unknown>)[name];
  if (value === undefined) return undefined;
  if (typeof value !== "string") throw new HttpError(400, "BAD_REQUEST", `Query parameter "${name}" must be given once.`);
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

/** ?session=2026/2027&semester=1, falling back to the default term when both are missing. */
export async function termFromQuery(req: Request, fallback: () => Promise<Term>): Promise<Term> {
  const session = queryString(req, "session");
  const semester = queryString(req, "semester");
  if (session === undefined && semester === undefined) return fallback();
  if (!session || !/^\d{4}\/\d{4}$/.test(session)) {
    throw new HttpError(400, "BAD_REQUEST", 'session must look like "2026/2027".');
  }
  const n = Number(semester);
  if (![1, 2, 3].includes(n)) throw new HttpError(400, "BAD_REQUEST", "semester must be 1, 2 or 3.");
  return { academicSession: session, semester: n };
}

export function dayFromQuery(req: Request): DayCode | undefined {
  const day = queryString(req, "day");
  if (day === undefined) return undefined;
  const normalised = day.slice(0, 1).toUpperCase() + day.slice(1, 3).toLowerCase();
  if (!(DAY_CODES as readonly string[]).includes(normalised)) {
    throw new HttpError(400, "BAD_REQUEST", "day must be one of Mon, Tue, Wed, Thu or Fri.");
  }
  return normalised as DayCode;
}

/** Accepts the role names used by the login screen and by the database. */
export function parseRole(value: unknown): Role | null {
  if (typeof value !== "string") return null;
  switch (value.trim().toLowerCase()) {
    case "student":
      return "Student";
    case "lecturer":
      return "Lecturer";
    case "admin":
    case "administrator":
      return "Admin";
    default:
      return null;
  }
}

export interface LoginBody {
  role: Role;
  utmId: string;
  password: string;
  rememberMe: boolean;
}

/** Server-side copy of the client's validateNonEmptyFields() check. */
export function parseLoginBody(body: unknown): LoginBody {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const role = parseRole(b.role);
  const utmId = typeof b.utmId === "string" ? b.utmId.trim() : "";
  const password = typeof b.password === "string" ? b.password : "";
  if (!role) throw new HttpError(400, "VALIDATION_ERROR", "Select Student, Lecturer or Administrator.");
  if (!utmId || !password) throw new HttpError(400, "VALIDATION_ERROR", "Enter your UTM ID and password.");
  if (utmId.length > 20 || password.length > 200) throw new HttpError(400, "VALIDATION_ERROR", "UTM ID or password is too long.");
  return { role, utmId, password, rememberMe: b.rememberMe === true };
}
