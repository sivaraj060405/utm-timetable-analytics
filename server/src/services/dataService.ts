import type { AppConfig } from "../config.js";
import { HttpError } from "../middleware/errors.js";
import type { CourseRepository } from "../repositories/courseRepository.js";
import type { RoomRepository } from "../repositories/roomRepository.js";
import type { Term, TimetableRepository } from "../repositories/timetableRepository.js";
import type { ApiMeta, Room, RoomBookingsPayload, Semester } from "../types.js";
import { TtmsError, type TtmsClient } from "./ttmsProxy.js";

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
  constructor(
    private readonly config: AppConfig,
    private readonly timetables: TimetableRepository,
    private readonly roomsRepo: RoomRepository,
    private readonly coursesRepo: CourseRepository,
    private readonly ttms: TtmsClient | null,
    private readonly now: () => Date = () => new Date(),
  ) {}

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

  /** The term to use when the client does not name one: the newest term in the database. */
  async defaultTerm(): Promise<Term> {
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
            "TTMS gives slot numbers, not clock times. Times shown assume slot n starts at (n + 6):00 and are not confirmed.",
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
