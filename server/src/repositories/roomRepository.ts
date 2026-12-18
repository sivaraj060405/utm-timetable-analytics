import type { SqlClient } from "../db/client.js";
import { DAY_CODES, type DayCode, type Room, type RoomBooking } from "../types.js";
import { toHHMM, type Term } from "./timetableRepository.js";

interface RoomRow {
  room_code: string;
  room_name: string;
  building_block: string;
  room_type: string;
  capacity: number;
}

export class RoomRepository {
  constructor(private readonly db: SqlClient) {}

  async list(): Promise<Room[]> {
    const rows = await this.db.query<RoomRow>("SELECT * FROM ROOM ORDER BY building_block, room_code");
    return rows.map(toRoom);
  }

  async findByCode(roomCode: string): Promise<Room | undefined> {
    const rows = await this.db.query<RoomRow>("SELECT * FROM ROOM WHERE UPPER(room_code) = UPPER($1)", [roomCode.trim()]);
    return rows[0] ? toRoom(rows[0]) : undefined;
  }

  /**
   * Weekly class bookings for every room in the term, built from TIMETABLE_SLOT.
   * Lecturer names are included only when the caller is an Administrator.
   */
  async bookings(term: Term, includeLecturer: boolean): Promise<RoomBooking[]> {
    const rows = await this.db.query<{
      room_code: string;
      day_of_week: string;
      start_time: string;
      end_time: string;
      course_code: string;
      course_name: string | null;
      section_number: string;
      lecturer_name: string | null;
    }>(
      `SELECT ts.room_code, ts.day_of_week, ts.start_time, ts.end_time,
              cs.course_code, c.course_name, cs.section_number, u.full_name AS lecturer_name
         FROM TIMETABLE_SLOT ts
         JOIN COURSE_SECTION cs ON cs.section_id = ts.section_id
         LEFT JOIN COURSE c     ON c.course_code = cs.course_code
         LEFT JOIN "USER" u     ON u.user_id = cs.lecturer_id
        WHERE cs.academic_session = $1 AND cs.semester = $2
        ORDER BY ts.room_code, ts.day_of_week, ts.start_time`,
      [term.academicSession, term.semester],
    );

    const bookings: RoomBooking[] = [];
    for (const r of rows) {
      const start = toHHMM(r.start_time);
      const end = toHHMM(r.end_time);
      if (!start || !end || !(DAY_CODES as readonly string[]).includes(r.day_of_week)) continue; // incomplete record
      const booking: RoomBooking = {
        roomCode: r.room_code,
        dayOfWeek: r.day_of_week as DayCode,
        startTime: start,
        endTime: end,
        kind: "class",
        courseCode: r.course_code,
        courseName: r.course_name ?? null,
        sectionNumber: r.section_number,
      };
      if (includeLecturer) booking.lecturerName = r.lecturer_name ?? null;
      bookings.push(booking);
    }
    return bookings;
  }

  /** Rooms with at least one slot in the term. Rooms not listed have "Schedule unknown". */
  async roomsWithSchedule(term: Term): Promise<string[]> {
    const rows = await this.db.query<{ room_code: string }>(
      `SELECT DISTINCT ts.room_code
         FROM TIMETABLE_SLOT ts
         JOIN COURSE_SECTION cs ON cs.section_id = ts.section_id
        WHERE cs.academic_session = $1 AND cs.semester = $2
        ORDER BY ts.room_code`,
      [term.academicSession, term.semester],
    );
    return rows.map((r) => r.room_code);
  }

  /** Caches rooms fetched from TTMS (hybrid and ttms modes). */
  async upsertMany(rooms: Room[]): Promise<void> {
    for (const r of rooms) {
      await this.db.execute(
        `INSERT INTO ROOM (room_code, room_name, building_block, room_type, capacity)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (room_code) DO UPDATE SET
           room_name = EXCLUDED.room_name,
           building_block = EXCLUDED.building_block,
           room_type = EXCLUDED.room_type,
           capacity = EXCLUDED.capacity`,
        [r.roomCode, r.roomName.slice(0, 60), r.buildingBlock.slice(0, 10), r.roomType.slice(0, 20), r.capacity ?? 0],
      );
    }
  }
}

function toRoom(r: RoomRow): Room {
  const capacity = Number(r.capacity);
  return {
    roomCode: r.room_code,
    roomName: r.room_name,
    buildingBlock: r.building_block,
    roomType: r.room_type,
    capacity: capacity > 0 ? capacity : null,
  };
}
