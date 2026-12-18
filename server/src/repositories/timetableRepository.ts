import type { SqlClient } from "../db/client.js";
import { DAY_CODES, type ClassType, type DayCode, type Semester, type TimetableEntry } from "../types.js";

export interface Term {
  academicSession: string;
  semester: number;
}

export interface FacultyFilters {
  courseCode?: string;
  lecturerId?: string;
  day?: DayCode;
}

interface SlotRow {
  slot_id: string;
  section_id: string;
  course_code: string;
  course_name: string | null;
  credit_hours: number | null;
  section_number: string;
  academic_session: string;
  semester: number;
  enrolled_count: number | null;
  lecturer_id: string | null;
  lecturer_name: string | null;
  room_code: string | null;
  room_name: string | null;
  building_block: string | null;
  room_type: string | null;
  capacity: number | null;
  day_of_week: string | null;
  start_time: string | null;
  end_time: string | null;
  duration_hours: number | null;
}

// LEFT JOINs keep a slot visible even when its course, room or lecturer record is
// missing, so the client can show "Not available" instead of losing the class.
const BASE_SELECT = `
  SELECT ts.slot_id, ts.section_id, cs.course_code, c.course_name, c.credit_hours,
         cs.section_number, cs.academic_session, cs.semester, cs.enrolled_count,
         cs.lecturer_id, l.full_name AS lecturer_name,
         ts.room_code, r.room_name, r.building_block, r.room_type, r.capacity,
         ts.day_of_week, ts.start_time, ts.end_time, ts.duration_hours
    FROM TIMETABLE_SLOT ts
    JOIN COURSE_SECTION cs ON cs.section_id = ts.section_id
    LEFT JOIN COURSE c     ON c.course_code = cs.course_code
    LEFT JOIN ROOM r       ON r.room_code = ts.room_code
    LEFT JOIN "USER" l     ON l.user_id = cs.lecturer_id`;

const ORDER_BY = `
  ORDER BY CASE ts.day_of_week WHEN 'Mon' THEN 1 WHEN 'Tue' THEN 2 WHEN 'Wed' THEN 3
                               WHEN 'Thu' THEN 4 WHEN 'Fri' THEN 5 ELSE 6 END,
           ts.start_time, cs.course_code, cs.section_number`;

export class TimetableRepository {
  constructor(private readonly db: SqlClient) {}

  /** UC02 for a Student: slots of Registered enrolments only (Dropped are excluded). */
  async forStudent(studentId: string, term: Term): Promise<TimetableEntry[]> {
    const rows = await this.db.query<SlotRow>(
      `${BASE_SELECT}
        JOIN STUDENT_ENROLLMENT e ON e.section_id = cs.section_id
       WHERE e.student_id = $1 AND e.enrollment_status = 'Registered'
         AND cs.academic_session = $2 AND cs.semester = $3
       ${ORDER_BY}`,
      [studentId, term.academicSession, term.semester],
    );
    return rows.map(toEntry);
  }

  /** UC02 for a Lecturer: slots of the sections assigned to them. */
  async forLecturer(lecturerId: string, term: Term): Promise<TimetableEntry[]> {
    const rows = await this.db.query<SlotRow>(
      `${BASE_SELECT}
       WHERE cs.lecturer_id = $1 AND cs.academic_session = $2 AND cs.semester = $3
       ${ORDER_BY}`,
      [lecturerId, term.academicSession, term.semester],
    );
    return rows.map(toEntry);
  }

  /** UC10: every class held in one venue (room) during the term. */
  async forRoom(roomCode: string, term: Term): Promise<TimetableEntry[]> {
    const rows = await this.db.query<SlotRow>(
      `${BASE_SELECT}
       WHERE UPPER(ts.room_code) = UPPER($1) AND cs.academic_session = $2 AND cs.semester = $3
       ${ORDER_BY}`,
      [roomCode, term.academicSession, term.semester],
    );
    return rows.map(toEntry);
  }

  /** UC03/UC06 for the Administrator: every slot in the faculty for the term. */
  async forFaculty(term: Term, filters: FacultyFilters = {}): Promise<TimetableEntry[]> {
    const params: (string | number)[] = [term.academicSession, term.semester];
    const where = ["cs.academic_session = $1", "cs.semester = $2"];
    const add = (clause: (n: string) => string, value: string) => {
      params.push(value);
      where.push(clause(`$${params.length}`));
    };
    if (filters.courseCode) add((n) => `UPPER(cs.course_code) LIKE ${n}`, `%${filters.courseCode.toUpperCase()}%`);
    if (filters.lecturerId) add((n) => `cs.lecturer_id = ${n}`, filters.lecturerId);
    if (filters.day) add((n) => `ts.day_of_week = ${n}`, filters.day);
    const rows = await this.db.query<SlotRow>(`${BASE_SELECT} WHERE ${where.join(" AND ")} ${ORDER_BY}`, params);
    return rows.map(toEntry);
  }

  /** Terms that have sections in the database, newest first. */
  async listTerms(): Promise<Semester[]> {
    const rows = await this.db.query<{ academic_session: string; semester: number }>(
      `SELECT DISTINCT academic_session, semester FROM COURSE_SECTION
        ORDER BY academic_session DESC, semester DESC`,
    );
    return rows.map((r) => ({
      academicSession: r.academic_session,
      semester: Number(r.semester),
      label: semesterLabel(r.academic_session, Number(r.semester)),
    }));
  }
}

export function semesterLabel(academicSession: string, semester: number): string {
  return `${academicSession} - Semester ${semester}`;
}

/** Lab rooms hold lab classes and tutorial rooms hold tutorials; everything else is a lecture. */
export function classTypeForRoom(roomType: string | null): ClassType {
  const t = (roomType ?? "").toLowerCase();
  if (t.includes("lab") || t.includes("makmal")) return "LAB";
  if (t.includes("tutorial")) return "TUTORIAL";
  return "LECTURE";
}

/** 'HH:MM:SS' or 'HH:MM' to 'HH:MM'; anything else becomes null. */
export function toHHMM(value: string | null): string | null {
  if (!value) return null;
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value.trim());
  if (!m) return null;
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

function toDay(value: string | null): DayCode | null {
  return value && (DAY_CODES as readonly string[]).includes(value) ? (value as DayCode) : null;
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toEntry(r: SlotRow): TimetableEntry {
  return {
    slotId: r.slot_id,
    sectionId: r.section_id,
    courseCode: r.course_code,
    courseName: r.course_name ?? null,
    creditHours: toNumber(r.credit_hours),
    sectionNumber: r.section_number,
    academicSession: r.academic_session,
    semester: Number(r.semester),
    enrolledCount: toNumber(r.enrolled_count),
    lecturerId: r.lecturer_id ?? null,
    lecturerName: r.lecturer_name ?? null,
    roomCode: r.room_code ?? null,
    roomName: r.room_name ?? null,
    buildingBlock: r.building_block ?? null,
    roomType: r.room_type ?? null,
    capacity: toNumber(r.capacity),
    dayOfWeek: toDay(r.day_of_week),
    startTime: toHHMM(r.start_time),
    endTime: toHHMM(r.end_time),
    durationHours: toNumber(r.duration_hours),
    classType: classTypeForRoom(r.room_type),
  };
}
