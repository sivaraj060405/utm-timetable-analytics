import type { AppConfig } from "../config.js";
import { HttpError } from "../middleware/errors.js";
import type { CourseRepository } from "../repositories/courseRepository.js";
import type { RoomRepository } from "../repositories/roomRepository.js";
import type { Term, TimetableRepository } from "../repositories/timetableRepository.js";
import { semesterLabel } from "../repositories/timetableRepository.js";
import type { ApiMeta, Room, RoomBookingsPayload, Semester, TimetableEntry, UserProfile } from "../types.js";
import { TtmsError, type TtmsClient } from "./ttmsProxy.js";
import { TtmsTimetables } from "./ttmsTimetables.js";

export interface Sourced<T> {
  data: T;
  meta: ApiMeta;
}

const FALLBACK_WARNING = "UTM TTMS is unavailable, so the last data stored in the local database is shown.";

/**
 * Chooses where each kind of data comes from:
 *  - database: everything from SQLite.
 *  - hybrid / ttms: semesters, rooms and room bookings come live from TTMS
 *    (rooms and courses are also cached into SQLite); personal and faculty
 *    timetables still come from SQLite, because TTMS has no verified
 *    per-person timetable entity. If TTMS fails, SQLite is used with a warning.
 */
export class DataService {
  /** Live timetables built from TTMS (DATA_SOURCE=ttms only). */
  readonly tt: TtmsTimetables | null;

  constructor(
    private readonly config: AppConfig,
    private readonly timetables: TimetableRepository,
    private readonly roomsRepo: RoomRepository,
    private readonly coursesRepo: CourseRepository,
    private readonly ttms: TtmsClient | null,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.tt = config.dataSource === "ttms" && ttms ? new TtmsTimetables(ttms, config.ttms.slotHourOffset, config.ttms.maxConcurrency) : null;
  }

  /** True when personal, faculty and lookup timetables come from TTMS. */
  get ttmsTimetables(): boolean {
    return this.tt !== null;
  }

  /** Runs a TTMS request and turns a TTMS failure into a clear 502 for the user. */
  async fromTtms<T>(fn: (tt: TtmsTimetables, ttms: TtmsClient) => Promise<T>): Promise<T> {
    try {
      return await fn(this.tt!, this.ttms!);
    } catch (err) {
      if (err instanceof TtmsError) {
        console.error("[ttms]", err.message);
        throw new HttpError(502, "TTMS_UNAVAILABLE", "UTM TTMS could not be reached. Please try again in a moment.");
      }
      throw err;
    }
  }

  /** The current term according to TTMS term dates (falls back to the newest semester 1 or 2). */
  async currentTtmsTerm(): Promise<Term> {
    const list = (await this.ttms!.semesters()).filter((s) => s.semester === 1 || s.semester === 2);
    const today = this.now().toISOString().slice(0, 10);
    const current = list.find((s) => s.startDate && s.endDate && s.startDate <= today && today <= s.endDate) ?? list[0];
    return { academicSession: current.academicSession, semester: current.semester };
  }

  /**
   * Semester list for the signed-in user. With TTMS, students and lecturers see
   * the terms in which they have classes plus the current term, and the newest
   * term with classes is marked as the default.
   */
  async semestersFor(user: UserProfile): Promise<Sourced<Semester[]>> {
    if (!this.tt) return this.semesters();
    return this.fromTtms(async (tt, ttms) => {
      const all = (await ttms.semesters()).filter((s) => s.semester === 1 || s.semester === 2);
      const current = await this.currentTtmsTerm();
      const key = (t: Term) => `${t.academicSession}-${t.semester}`;
      if (user.role === "Admin") {
        // The Academic Office may need older records (for example a student's past semesters): six sessions.
        const list = all.slice(0, 12).map((s) => ({ ...s, isDefault: key(s) === key(current) }));
        return { data: list, meta: this.meta("ttms") };
      }
      const own =
        user.role === "Student" ? await tt.studentTerms(user.utmId) : await tt.lecturerTerms(staffNoOf(user) ?? "");
      const wanted = new Map<string, Term>();
      for (const t of [current, ...own.slice(0, 6)]) wanted.set(key(t), t);
      const byKey = new Map(all.map((s) => [key(s), s]));
      const defaultKey = own.length ? key(own[0]) : key(current);
      const list = [...wanted.values()]
        .sort((a, b) => b.academicSession.localeCompare(a.academicSession) || b.semester - a.semester)
        .map((t) => ({ ...(byKey.get(key(t)) ?? { ...t, label: semesterLabel(t.academicSession, t.semester) }), isDefault: key(t) === defaultKey }));
      return { data: list, meta: this.meta("ttms") };
    });
  }

  /** UC02: the signed-in student's or lecturer's own classes from TTMS. */
  personalFromTtms(user: UserProfile, term: Term): Promise<TimetableEntry[]> {
    return this.fromTtms((tt) => {
      if (user.role === "Student") return tt.forStudent(user.utmId, term);
      const staffNo = staffNoOf(user);
      return staffNo ? tt.forLecturer(staffNo, term) : tt.forLecturerName(user.fullName, term);
    });
  }

  get live(): boolean {
    return this.config.dataSource !== "database" && this.ttms !== null;
  }

  meta(source: "database" | "ttms", warnings: string[] = []): ApiMeta {
    return { source, generatedAt: this.now().toISOString(), ...(warnings.length ? { warnings } : {}) };
  }

  async semesters(): Promise<Sourced<Semester[]>> {
    if (this.live) {
      try {
        const list = (await this.ttms!.semesters()).filter((s) => s.semester === 1 || s.semester === 2).slice(0, 6);
        return { data: list, meta: this.meta("ttms") };
      } catch (err) {
        if (!(err instanceof TtmsError)) throw err;
        return { data: await this.timetables.listTerms(), meta: this.meta("database", [FALLBACK_WARNING]) };
      }
    }
    return { data: await this.timetables.listTerms(), meta: this.meta("database") };
  }

  /** The term to use when the client does not name one: the current TTMS term, or the newest term in the database. */
  async defaultTerm(): Promise<Term> {
    if (this.tt) return this.fromTtms(() => this.currentTtmsTerm());
    const latest = (await this.timetables.listTerms())[0];
    if (!latest) throw new HttpError(404, "NO_TERMS", "No timetable data has been loaded yet.");
    return { academicSession: latest.academicSession, semester: latest.semester };
  }

  async rooms(): Promise<Sourced<Room[]>> {
    if (this.live) {
      try {
        const rooms = await this.ttms!.rooms();
        await this.roomsRepo.upsertMany(rooms);
        return { data: rooms, meta: this.meta("ttms") };
      } catch (err) {
        if (!(err instanceof TtmsError)) throw err;
        return { data: await this.roomsRepo.list(), meta: this.meta("database", [FALLBACK_WARNING]) };
      }
    }
    return { data: await this.roomsRepo.list(), meta: this.meta("database") };
  }

  /** UC07/UC08 raw data. The client works out booking status and utilisation from it. */
  async roomBookings(term: Term, isAdmin: boolean): Promise<Sourced<RoomBookingsPayload>> {
    if (this.live) {
      try {
        const rooms = await this.ttms!.rooms();
        const { bookings, roomsWithSchedule } = await this.ttms!.roomBookings(term, rooms.map((r) => r.roomCode));
        return {
          data: { ...term, rooms, bookings, roomsWithSchedule, slotTimesEstimated: true },
          meta: this.meta("ttms", [
            "Class times are worked out from TTMS slot numbers (slot 2 starts at 8:00 AM, each slot is one hour).",
          ]),
        };
      } catch (err) {
        if (!(err instanceof TtmsError)) throw err;
        return { data: await this.roomBookingsFromDatabase(term, isAdmin), meta: this.meta("database", [FALLBACK_WARNING]) };
      }
    }
    return { data: await this.roomBookingsFromDatabase(term, isAdmin), meta: this.meta("database") };
  }

  private async roomBookingsFromDatabase(term: Term, isAdmin: boolean): Promise<RoomBookingsPayload> {
    const [rooms, bookings, roomsWithSchedule] = await Promise.all([
      this.roomsRepo.list(),
      this.roomsRepo.bookings(term, isAdmin),
      this.roomsRepo.roomsWithSchedule(term),
    ]);
    return { ...term, rooms, bookings, roomsWithSchedule, slotTimesEstimated: false };
  }

  /** hybrid/ttms: copies the TTMS room list and course catalogue into SQLite. */
  async syncCatalogue(): Promise<{ rooms: number; courses: number }> {
    if (!this.live) return { rooms: 0, courses: 0 };
    const semesters = await this.ttms!.semesters();
    const current = semesters.find((s) => s.semester === 1 || s.semester === 2) ?? semesters[0];
    const rooms = await this.ttms!.rooms();
    await this.roomsRepo.upsertMany(rooms);
    const courses = await this.ttms!.courses(current);
    await this.coursesRepo.upsertMany(courses);
    return { rooms: rooms.length, courses: courses.length };
  }
}

/** Lecturers signed in through TTMS have user_id "L" + their TTMS staff number (no_pekerja). */
export function staffNoOf(user: { userId: string; role: string }): string | null {
  return user.role === "Lecturer" && /^L\d+$/.test(user.userId) ? user.userId.slice(1) : null;
}
