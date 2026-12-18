/**
 * :SPA Controller -> :TTMS Web Service (SRS Table 5.1).
 * Every request goes to a relative /api/... path, so in production the SPA and
 * the API share one domain (no CORS), and in development Vite forwards /api to
 * the Express server on port 4000.
 */
import type {
  ApiErrorBody,
  ApiResponse,
  LecturerSummary,
  LoginResult,
  PersonSummary,
  PersonTimetablePayload,
  Room,
  RoomBookingsPayload,
  Semester,
  TimetableEntry,
  UserProfile,
  VenueTimetablePayload,
} from "../types/api";

export class ApiError extends Error {
  constructor(
    /** HTTP status, or 0 when the server could not be reached. */
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }

  get isNetworkError() {
    return this.status === 0;
  }

  /** 401: the token is missing, unknown, logged out or expired. */
  get isUnauthenticated() {
    return this.status === 401;
  }
}

export type Term = { academicSession: string; semester: number };

type TokenProvider = () => string | null;
let tokenProvider: TokenProvider = () => null;
let onUnauthenticated: (() => void) | null = null;

/** SessionContext registers how to read the current token and what to do when the server rejects it. */
export function configureApiClient(options: { getToken: TokenProvider; onUnauthenticated?: () => void }) {
  tokenProvider = options.getToken;
  onUnauthenticated = options.onUnauthenticated ?? null;
}

const REQUEST_TIMEOUT_MS = 20_000;

async function request<T>(method: "GET" | "POST", path: string, body?: unknown, token = tokenProvider()): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "NETWORK", "The timetable server could not be reached. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 204) return undefined as T;
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const error = (payload as ApiErrorBody | null)?.error;
    const apiError = new ApiError(
      response.status,
      error?.code ?? "HTTP_ERROR",
      error?.message ?? `The server answered with status ${response.status}. Please try again.`,
    );
    if (apiError.isUnauthenticated && token && path !== "/auth/login") onUnauthenticated?.();
    throw apiError;
  }
  return payload as T;
}

const termQuery = (term?: Term) =>
  term ? `?session=${encodeURIComponent(term.academicSession)}&semester=${term.semester}` : "";

// ---------------------------------------------------------------- authentication (UC01, UC09)

/** UC01 step 4: sends the credentials; the server checks them and, for Administrators, admin access. */
export async function ajaxAuthenticate(input: {
  utmId: string;
  password: string;
  rememberMe: boolean;
}): Promise<LoginResult> {
  const result = await request<{ data: LoginResult }>("POST", "/auth/login", input, null);
  return result.data;
}

/** Restores a session after a page reload. */
export async function ajaxGetCurrentUser(token: string): Promise<{ user: UserProfile; sessionId: string; expiresAt: string }> {
  const result = await request<{ data: { user: UserProfile; sessionId: string; expiresAt: string } }>(
    "GET",
    "/auth/me",
    undefined,
    token,
  );
  return result.data;
}

/** UC09: marks USER_SESSION as Expired on the server. */
export async function ajaxLogout(token: string): Promise<void> {
  await request<void>("POST", "/auth/logout", undefined, token);
}

// ---------------------------------------------------------------- data

export async function ajaxGetSemesters(): Promise<ApiResponse<Semester[]>> {
  return request("GET", "/semesters");
}

/** Students: Registered enrolments only. Lecturers: assigned sections. */
export async function ajaxGetTimetable(term?: Term): Promise<ApiResponse<Term & { entries: TimetableEntry[] }>> {
  return request("GET", `/timetable${termQuery(term)}`);
}

/** Administrators: the whole faculty timetable. */
export async function ajaxGetFacultyTimetable(term?: Term): Promise<ApiResponse<Term & { entries: TimetableEntry[] }>> {
  return request("GET", `/faculty/timetable${termQuery(term)}`);
}

export async function ajaxGetFacultyLecturers(term?: Term): Promise<ApiResponse<LecturerSummary[]>> {
  return request("GET", `/faculty/lecturers${termQuery(term)}`);
}

export async function ajaxGetRooms(): Promise<ApiResponse<Room[]>> {
  return request("GET", "/rooms");
}

export async function ajaxGetRoomBookings(term?: Term): Promise<ApiResponse<RoomBookingsPayload>> {
  return request("GET", `/rooms/bookings${termQuery(term)}`);
}

// ------------------------------------------------ UC10 / UC11 lookups

export type PeopleType = "lecturer" | "student";

/** UC11 directory. Lecturers for everyone; students for the Administrator only. */
export async function ajaxGetPeople(type: PeopleType): Promise<ApiResponse<PersonSummary[]>> {
  return request("GET", `/lookup/people?type=${type}`);
}

/** UC11: a lecturer's (or, for the Administrator, a student's) weekly timetable. */
export async function ajaxGetPersonTimetable(userId: string, term?: Term): Promise<ApiResponse<PersonTimetablePayload>> {
  return request("GET", `/lookup/people/${encodeURIComponent(userId)}/timetable${termQuery(term)}`);
}

/** UC10: every class held in one venue during the term. */
export async function ajaxGetVenueTimetable(roomCode: string, term?: Term): Promise<ApiResponse<VenueTimetablePayload>> {
  return request("GET", `/lookup/venues/${encodeURIComponent(roomCode)}/timetable${termQuery(term)}`);
}
