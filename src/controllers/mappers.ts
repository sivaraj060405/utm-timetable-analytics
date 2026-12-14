/**
 * Converts API records into the shapes the existing UI and utilities use, so the
 * calculation code (clashes, workload, free time, rooms) is unchanged.
 */
import type { Room as ApiRoom, RoomBooking as ApiBooking, Semester, TimetableEntry, Role, UserProfile } from "../types/api";
import type { Room, RoomBooking } from "../types/rooms";
import type { AuthenticatedPrincipal, ClassType, SemesterOption, TimetableClass, UserRole, Weekday } from "../types/timetable";

export const NOT_AVAILABLE = "Not available";

const DAY_FROM_CODE: Record<string, Weekday> = {
  Mon: "monday",
  Tue: "tuesday",
  Wed: "wednesday",
  Thu: "thursday",
  Fri: "friday",
};

const CLASS_TYPE: Record<TimetableEntry["classType"], ClassType> = {
  LECTURE: "Lecture",
  TUTORIAL: "Tutorial",
  LAB: "Laboratory",
};

const COLOURS: TimetableClass["color"][] = ["blue", "teal", "violet", "amber"];

/** The same course always gets the same accent colour. */
export function colourForCourse(courseCode: string): TimetableClass["color"] {
  let hash = 0;
  for (const ch of courseCode) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return COLOURS[hash % COLOURS.length];
}

export function roleFromApi(role: Role): UserRole {
  return role === "Admin" ? "admin" : role === "Lecturer" ? "lecturer" : "student";
}

export function roleToApi(role: UserRole): Role {
  return role === "admin" ? "Admin" : role === "lecturer" ? "Lecturer" : "Student";
}

export function toPrincipal(user: UserProfile): AuthenticatedPrincipal {
  return {
    id: user.userId,
    utmId: user.utmId,
    displayName: user.fullName,
    email: user.email,
    role: roleFromApi(user.role),
  };
}

export function semesterId(academicSession: string, semester: number) {
  return `${academicSession}-${semester}`;
}

export function toSemesterOption(s: Semester): SemesterOption {
  return { id: semesterId(s.academicSession, s.semester), session: s.academicSession, semester: s.semester, label: s.label };
}

export function termFromSemesterId(id: string): { academicSession: string; semester: number } | null {
  const m = /^(\d{4}\/\d{4})-(\d)$/.exec(id);
  return m ? { academicSession: m[1], semester: Number(m[2]) } : null;
}

export interface MappedTimetable {
  classes: TimetableClass[];
  /** Slots left out because their day or time is missing (UC06 alternative flow). */
  skipped: TimetableEntry[];
}

/** TIMETABLE_SLOT rows -> TimetableClass. Rows without a usable day/time are set aside, not guessed. */
export function toTimetableClasses(entries: TimetableEntry[]): MappedTimetable {
  const classes: TimetableClass[] = [];
  const skipped: TimetableEntry[] = [];
  for (const e of entries) {
    const day = e.dayOfWeek ? DAY_FROM_CODE[e.dayOfWeek] : undefined;
    if (!day || !e.startTime || !e.endTime || e.startTime >= e.endTime) {
      skipped.push(e);
      continue;
    }
    const lecturer = e.lecturerId ? { id: e.lecturerId, name: e.lecturerName ?? NOT_AVAILABLE } : null;
    classes.push({
      id: e.slotId,
      day,
      courseCode: e.courseCode,
      courseName: e.courseName ?? NOT_AVAILABLE,
      classType: CLASS_TYPE[e.classType] ?? "Lecture",
      startTime: e.startTime,
      endTime: e.endTime,
      room: e.roomCode ?? undefined,
      roomName: e.roomName,
      buildingBlock: e.buildingBlock,
      lecturer: e.lecturerName ?? undefined,
      lecturerIds: lecturer ? [lecturer.id] : [],
      lecturers: lecturer ? [lecturer] : [],
      studentGroups: [e.sectionNumber],
      sectionId: e.sectionId,
      sectionNumber: e.sectionNumber,
      creditHours: e.creditHours,
      enrolledCount: e.enrolledCount,
      color: colourForCourse(e.courseCode),
    });
  }
  return { classes, skipped };
}

const ROOM_TYPE_LABEL: Record<string, string> = { Lab: "Laboratory" };

export function toRooms(rooms: ApiRoom[], roomsWithSchedule: string[]): Room[] {
  const known = new Set(roomsWithSchedule);
  return rooms.map((r) => ({
    id: r.roomCode,
    name: r.roomName,
    shortName: r.roomCode,
    building: r.buildingBlock,
    type: ROOM_TYPE_LABEL[r.roomType] ?? r.roomType,
    capacity: r.capacity ?? undefined,
    scheduleKnown: known.has(r.roomCode),
  }));
}

export function toRoomBookings(bookings: ApiBooking[]): RoomBooking[] {
  return bookings.map((b, index) => ({
    id: `${b.roomCode}-${b.dayOfWeek}-${b.startTime}-${index}`,
    roomId: b.roomCode,
    day: DAY_FROM_CODE[b.dayOfWeek],
    startTime: b.startTime,
    endTime: b.endTime,
    courseCode: b.courseCode ?? "Event",
    courseName: b.courseCode ? (b.courseName ?? "") : "Room event",
    sectionNumber: b.sectionNumber ?? undefined,
    kind: b.kind,
    lecturer: b.lecturerName ?? undefined,
    studentGroups: b.sectionNumber ? [b.sectionNumber] : [],
  }));
}
