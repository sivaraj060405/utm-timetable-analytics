/**
 * Builds the app's timetable entries from live UTM TTMS data (DATA_SOURCE=ttms).
 *
 *  - Student:  pelajar_subjek (registered sections) -> jadual_subjek per section
 *  - Lecturer: pensyarah_subjek (sections taught)   -> jadual_subjek per section
 *  - Venue:    jadual_ruang for the room
 *  - Faculty:  jadual_ruang for every faculty room
 *  - Names, lecturers and enrolment come from subjek_seksyen for the term.
 *
 * TTMS stores one record per day and one-hour slot. Consecutive slots of the
 * same section become one class, and sections taught together (same room,
 * time and lecturer: "combined sections") become one class, so they are not
 * reported as clashes.
 */
import { creditHoursFromCode } from "../repositories/courseRepository.js";
import type { Term } from "../repositories/timetableRepository.js";
import { DAY_CODES, type LecturerSummary, type Room, type TimetableEntry } from "../types.js";
import type { ClassCell, PersonSection, SectionIndex, TtmsClient } from "./ttmsProxy.js";

/** Lecturers found through subjek_seksyen are identified by name: "N-" + base64url(name). */
export function lecturerIdFromName(name: string): string {
  return "N-" + Buffer.from(name, "utf8").toString("base64url");
}
export function lecturerNameFromId(id: string): string | null {
  if (!id.startsWith("N-")) return null;
  const name = Buffer.from(id.slice(2), "base64url").toString("utf8").trim();
  return name.length > 0 && name.length <= 120 ? name : null;
}

export class TtmsTimetables {
  constructor(
    private readonly ttms: TtmsClient,
    private readonly slotHourOffset: number,
    private readonly concurrency: number,
  ) {}

  /** Terms in which the student was registered, newest first. */
  async studentTerms(matric: string): Promise<Term[]> {
    return termsOf(await this.ttms.studentSections(matric));
  }

  async lecturerTerms(staffNo: string): Promise<Term[]> {
    return termsOf(await this.ttms.lecturerSections(staffNo));
  }

  async forStudent(matric: string, term: Term): Promise<TimetableEntry[]> {
    const sections = (await this.ttms.studentSections(matric)).filter((s) => sameTerm(s, term));
    return this.fromSections(term, sections);
  }

  async forLecturer(staffNo: string, term: Term): Promise<TimetableEntry[]> {
    const sections = (await this.ttms.lecturerSections(staffNo)).filter((s) => sameTerm(s, term));
    return this.fromSections(term, sections);
  }

  /** A lecturer known only by name (lookup directory): their sections come from subjek_seksyen. */
  async forLecturerName(name: string, term: Term): Promise<TimetableEntry[]> {
    const index = await this.ttms.sectionIndex(term);
    const wanted = name.trim().toUpperCase();
    const sections: PersonSection[] = [];
    for (const s of index.sections.values()) {
      if (s.lecturers.some((l) => l.toUpperCase() === wanted)) {
        sections.push({ ...term, courseCode: s.courseCode, section: s.section, courseName: null, enrolled: s.enrolled });
      }
    }
    return this.fromSections(term, sections, index);
  }

  async forRoom(roomCode: string, term: Term): Promise<TimetableEntry[]> {
    const [cells, index, rooms] = await Promise.all([
      this.ttms.roomClasses(term, roomCode),
      this.ttms.sectionIndex(term),
      this.ttms.rooms(),
    ]);
    return this.build(term, cells, index, roomMap(rooms));
  }

  /** Every class held in the faculty's rooms (Administrator). */
  async forFaculty(term: Term): Promise<TimetableEntry[]> {
    const [rooms, index] = await Promise.all([this.ttms.rooms(), this.ttms.sectionIndex(term)]);
    const codes = rooms.map((r) => r.roomCode);
    const perRoom = await this.ttms.withRoomBatch(term, codes, () => mapLimit(rooms, this.concurrency, (r) => this.ttms.roomClasses(term, r.roomCode)));
    return this.build(term, perRoom.flat(), index, roomMap(rooms));
  }

  /** Lecturers who teach in the term, for filters and the lookup directory. */
  async lecturers(term: Term): Promise<LecturerSummary[]> {
    const index = await this.ttms.sectionIndex(term);
    const names = new Set<string>();
    for (const s of index.sections.values()) s.lecturers.forEach((l) => names.add(l));
    return [...names]
      .sort((a, b) => a.localeCompare(b))
      .map((fullName) => ({ lecturerId: lecturerIdFromName(fullName), fullName }));
  }

  private async fromSections(term: Term, sections: PersonSection[], knownIndex?: SectionIndex): Promise<TimetableEntry[]> {
    if (sections.length === 0) return [];
    const [index, rooms] = await Promise.all([knownIndex ?? this.ttms.sectionIndex(term), this.ttms.rooms()]);
    const perSection = await mapLimit(sections, this.concurrency, (s) => this.ttms.sectionClasses(term, s.courseCode, s.section));
    const names = new Map(sections.filter((s) => s.courseName).map((s) => [s.courseCode, s.courseName as string]));
    return this.build(term, perSection.flat(), index, roomMap(rooms), names);
  }

  private build(
    term: Term,
    cells: ClassCell[],
    index: SectionIndex,
    rooms: Map<string, Room>,
    extraNames: Map<string, string> = new Map(),
  ): TimetableEntry[] {
    // 1. consecutive slots of the same section, day and room -> one class
    const groups = new Map<string, ClassCell[]>();
    for (const c of cells) {
      const key = [c.courseCode, c.section, c.day, c.roomCode ?? ""].join("|");
      const g = groups.get(key);
      if (g) {
        if (!g.some((x) => x.slot === c.slot)) g.push(c);
      } else groups.set(key, [c]);
    }
    const runs: { cell: ClassCell; first: number; last: number }[] = [];
    for (const g of groups.values()) {
      const slots = g.map((c) => c.slot).sort((a, b) => a - b);
      let first = slots[0];
      let prev = slots[0];
      for (const s of slots.slice(1)) {
        if (s !== prev + 1) {
          runs.push({ cell: g[0], first, last: prev });
          first = s;
        }
        prev = s;
      }
      runs.push({ cell: g[0], first, last: prev });
    }

    // 2. combined sections -> one class. Two runs in the same room and day with
    //    overlapping times are one class when they share a lecturer or are the
    //    same course (same code or, for cross-listed codes, the same course name).
    const parent = runs.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const info = runs.map((r) => index.sections.get(`${r.cell.courseCode}-${r.cell.section}`));
    const courseKey = (i: number) => (index.courseNames.get(runs[i].cell.courseCode) ?? runs[i].cell.courseCode).toUpperCase();
    // Compare runs held in the same room on the same day whose times overlap.
    const byRoomDay = new Map<string, number[]>();
    runs.forEach((r, i) => {
      if (!r.cell.roomCode) return;
      const key = `${r.cell.day}|${r.cell.roomCode}`;
      byRoomDay.set(key, [...(byRoomDay.get(key) ?? []), i]);
    });
    for (const members of byRoomDay.values()) {
      for (let x = 0; x < members.length; x++) {
        for (let y = x + 1; y < members.length; y++) {
          const i = members[x];
          const k = members[y];
          const overlap = runs[i].first <= runs[k].last && runs[k].first <= runs[i].last;
          if (!overlap) continue;
          const lecturersI = info[i]?.lecturers ?? [];
          const shareLecturer = lecturersI.length > 0 && (info[k]?.lecturers ?? []).some((l) => lecturersI.includes(l));
          if (shareLecturer || courseKey(i) === courseKey(k)) parent[find(k)] = find(i);
        }
      }
    }
    const merged = new Map<number, { run: (typeof runs)[number]; sections: { code: string; section: string }[]; lecturers: string[] }>();
    runs.forEach((run, i) => {
      const root = find(i);
      const m = merged.get(root) ?? { run: { ...runs[root] }, sections: [], lecturers: [] };
      // A combined class lasts from the earliest start to the latest end of its sections.
      m.run.first = Math.min(m.run.first, run.first);
      m.run.last = Math.max(m.run.last, run.last);
      m.sections.push({ code: run.cell.courseCode, section: run.cell.section });
      for (const l of info[i]?.lecturers ?? []) if (!m.lecturers.includes(l)) m.lecturers.push(l);
      merged.set(root, m);
    });

    const hh = (n: number) => `${String(n).padStart(2, "0")}:00`;
    const entries: TimetableEntry[] = [];
    for (const { run, sections, lecturers } of merged.values()) {
      const { cell, first, last } = run;
      const codes = [...new Set(sections.map((s) => s.code))];
      const mainCode = codes[0];
      const byNumber = (x: { section: string }, y: { section: string }) => x.section.localeCompare(y.section, undefined, { numeric: true });
      const sectionLabel =
        codes.length === 1
          ? [...sections].sort(byNumber).map((s) => s.section).join(", ")
          : sections.map((s) => `${s.code}-${s.section}`).join(", ");
      const enrolled = sections.reduce<number | null>((sum, s) => {
        const n = index.sections.get(`${s.code}-${s.section}`)?.enrolled;
        return n === null || n === undefined ? sum : (sum ?? 0) + n;
      }, null);
      const room = cell.roomCode ? rooms.get(cell.roomCode) : undefined;
      const roomName = room?.roomName ?? (cell.roomShort && cell.roomName ? `${cell.roomShort} - ${cell.roomName}` : cell.roomName ?? cell.roomShort);
      const lecturerName = lecturers.length ? lecturers.join(", ") : null;
      entries.push({
        slotId: `${mainCode}-${sections[0].section}-${cell.day}-${first}`,
        sectionId: `${term.academicSession}-${term.semester}-${mainCode}-${sections[0].section}`,
        courseCode: codes.join(" / "),
        courseName: index.courseNames.get(mainCode) ?? extraNames.get(mainCode) ?? null,
        creditHours: creditHoursFromCode(mainCode),
        sectionNumber: sectionLabel,
        academicSession: term.academicSession,
        semester: term.semester,
        enrolledCount: enrolled,
        lecturerId: lecturers.length ? lecturerIdFromName(lecturers[0]) : null,
        lecturerName,
        roomCode: cell.roomCode,
        roomName: roomName ?? null,
        buildingBlock: cell.roomCode ? cell.roomCode.split("-")[0] : null,
        roomType: room?.roomType ?? null,
        capacity: room?.capacity ?? null,
        dayOfWeek: cell.day,
        startTime: hh(first + this.slotHourOffset),
        endTime: hh(last + this.slotHourOffset + 1),
        durationHours: last - first + 1,
        classType: room?.roomType === "Lab" ? "LAB" : "LECTURE",
      });
    }
    const dayIndex = (d: string | null) => DAY_CODES.indexOf(d as (typeof DAY_CODES)[number]);
    return entries.sort(
      (a, b) => dayIndex(a.dayOfWeek) - dayIndex(b.dayOfWeek) || (a.startTime ?? "").localeCompare(b.startTime ?? "") || a.courseCode.localeCompare(b.courseCode),
    );
  }
}

function sameTerm(s: { academicSession: string; semester: number }, t: Term): boolean {
  return s.academicSession === t.academicSession && s.semester === t.semester;
}

function termsOf(sections: PersonSection[]): Term[] {
  const seen = new Map<string, Term>();
  for (const s of sections) {
    if (s.semester !== 1 && s.semester !== 2) continue;
    seen.set(`${s.academicSession}-${s.semester}`, { academicSession: s.academicSession, semester: s.semester });
  }
  return [...seen.values()].sort((a, b) => b.academicSession.localeCompare(a.academicSession) || b.semester - a.semester);
}

function roomMap(rooms: Room[]): Map<string, Room> {
  return new Map(rooms.map((r) => [r.roomCode, r]));
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}
