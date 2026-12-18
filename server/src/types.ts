/**
 * Shapes returned by the REST API. The React client mirrors these in
 * src/types/api.ts, so keep both files in step.
 */

export type Role = "Student" | "Lecturer" | "Admin";
export type DayCode = "Mon" | "Tue" | "Wed" | "Thu" | "Fri";
export type DataSourceMode = "database" | "ttms" | "hybrid";
export type ClassType = "LECTURE" | "TUTORIAL" | "LAB";

export const DAY_CODES: readonly DayCode[] = ["Mon", "Tue", "Wed", "Thu", "Fri"];

export interface UserProfile {
  userId: string;
  utmId: string;
  fullName: string;
  email: string;
  role: Role;
  facultyCode: string;
}

export interface LoginResult {
  token: string;
  sessionId: string;
  expiresAt: string; // ISO 8601
  user: UserProfile;
  authSource: "database" | "ttms";
}

export interface Semester {
  academicSession: string; // e.g. 2026/2027
  semester: number; // 1, 2 or 3
  label: string; // e.g. 2026/2027 - Semester 1
  startDate?: string;
  endDate?: string;
  /** The term the client should open first (for TTMS accounts: the newest term with classes). */
  isDefault?: boolean;
}

/** One weekly class period, joined across TIMETABLE_SLOT, COURSE_SECTION, COURSE, ROOM and USER. */
export interface TimetableEntry {
  slotId: string;
  sectionId: string;
  courseCode: string;
  courseName: string | null;
  creditHours: number | null;
  sectionNumber: string;
  academicSession: string;
  semester: number;
  enrolledCount: number | null;
  lecturerId: string | null;
  lecturerName: string | null;
  roomCode: string | null;
  roomName: string | null;
  buildingBlock: string | null;
  roomType: string | null;
  capacity: number | null;
  dayOfWeek: DayCode | null;
  startTime: string | null; // HH:MM
  endTime: string | null; // HH:MM
  durationHours: number | null;
  classType: ClassType;
}

export interface Room {
  roomCode: string;
  roomName: string;
  buildingBlock: string;
  roomType: string;
  capacity: number | null; // null when unknown (TTMS reports 0)
}

/** A scheduled use of a room. Classes repeat weekly; events (TTMS only) have dates. */
export interface RoomBooking {
  roomCode: string;
  dayOfWeek: DayCode;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  kind: "class" | "event";
  courseCode: string | null;
  courseName?: string | null;
  sectionNumber: string | null;
  lecturerName?: string | null; // Administrator only
  validFrom?: string | null; // YYYY-MM-DD (TTMS records)
  validTo?: string | null;
}

export interface RoomBookingsPayload {
  academicSession: string;
  semester: number;
  rooms: Room[];
  bookings: RoomBooking[];
  /** Rooms that have at least one schedule record in this semester. Others are "Schedule unknown". */
  roomsWithSchedule: string[];
  /** TTMS slot times are an unconfirmed hypothesis; the client should say so when true. */
  slotTimesEstimated: boolean;
}

export interface LecturerSummary {
  lecturerId: string;
  fullName: string;
}

/** UC11: one entry in the person directory (no email or password data). */
export interface PersonSummary {
  userId: string;
  utmId: string;
  fullName: string;
  role: Role;
}

/** UC11: whose timetable is being shown. */
export interface PersonTimetablePayload {
  academicSession: string;
  semester: number;
  person: PersonSummary;
  entries: TimetableEntry[];
}

/** UC10: a venue (room) and every class held in it during the term. */
export interface VenueTimetablePayload {
  academicSession: string;
  semester: number;
  room: Room;
  entries: TimetableEntry[];
}

export interface ApiMeta {
  source: "database" | "ttms";
  generatedAt: string;
  warnings?: string[];
}

export interface ApiResponse<T> {
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorBody {
  error: { code: string; message: string };
}
