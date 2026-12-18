import type { Request } from "express";
import { HttpError } from "../middleware/errors.js";
import type { Term } from "../repositories/timetableRepository.js";
import { DAY_CODES, type DayCode } from "../types.js";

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

export interface LoginBody {
  utmId: string;
  password: string;
  rememberMe: boolean;
}

/** Server-side copy of the client's validateNonEmptyFields() check. */
export function parseLoginBody(body: unknown): LoginBody {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const utmId = typeof b.utmId === "string" ? b.utmId.trim() : "";
  const password = typeof b.password === "string" ? b.password : "";
  if (!utmId || !password) throw new HttpError(400, "VALIDATION_ERROR", "Enter your UTM ID and password.");
  if (utmId.length > 20 || password.length > 200) throw new HttpError(400, "VALIDATION_ERROR", "UTM ID or password is too long.");
  return { utmId, password, rememberMe: b.rememberMe === true };
}
