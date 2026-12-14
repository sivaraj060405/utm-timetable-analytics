/**
 * :TTMS Web Service participant (SRS Table 5.1).
 *
 * Server-side client for UTM's TTMS JSON web service and auth-admin.php.
 * Follows docs/ttms-api-investigation.md:
 *  - only allow-listed public entities are ever requested (no per-person lookups,
 *    no statistics rows);
 *  - every response is shape-checked, because TTMS answers bad input with
 *    HTTP 200 plus a help page, [null] or empty-looking objects;
 *  - free-text fields (catatan, kod_perkara) and lecturer names are dropped;
 *  - results are cached and requests run with limited concurrency.
 *
 * Calling TTMS from the server also avoids browser CORS and mixed-content
 * problems (TTMS is plain HTTP only).
 */
import type { TtmsConfig } from "../config.js";
import type { CourseInput } from "../repositories/courseRepository.js";
import { creditHoursFromCode } from "../repositories/courseRepository.js";
import { DAY_CODES, type DayCode, type Room, type RoomBooking, type Semester } from "../types.js";
import { semesterLabel, type Term } from "../repositories/timetableRepository.js";

export class TtmsError extends Error {}

/** Public entities this server may request. Everything else is refused. */
const ALLOWED_ENTITIES = ["sesisemester", "subjek", "subjek_seksyen", "ruang", "jadual_ruang", "jadual_subjek"] as const;
type AllowedEntity = (typeof ALLOWED_ENTITIES)[number];

/** TTMS day numbers: 1 = Sunday ... 7 = Saturday (verified). */
const TTMS_DAY: Record<number, DayCode> = { 2: "Mon", 3: "Tue", 4: "Wed", 5: "Thu", 6: "Fri" };

const CATALOGUE_TTL_MS = 24 * 60 * 60 * 1000;

type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

export class TtmsClient {
  private readonly cache = new Map<string, { expires: number; value: unknown }>();

  constructor(
    private readonly cfg: TtmsConfig,
    private readonly fetchImpl: FetchLike = (input, init) => fetch(input, init),
    private readonly now: () => number = Date.now,
  ) {}

  // ---------------------------------------------------------------- public data

  async semesters(): Promise<Semester[]> {
    return parseSemesters(await this.entity("sesisemester", {}, CATALOGUE_TTL_MS));
  }

  async rooms(): Promise<Room[]> {
    const raw = await this.entity("ruang", { kod_fakulti: this.cfg.facultyCode }, CATALOGUE_TTL_MS);
    return parseRooms(raw, this.cfg.roomCodePrefixes);
  }

  async courses(term: Term): Promise<CourseInput[]> {
    const raw = await this.entity("subjek", { sesi: term.academicSession, semester: String(term.semester) }, CATALOGUE_TTL_MS);
    return parseCourses(raw);
  }

  /** Weekly bookings for the given rooms (one jadual_ruang call per room, cached). */
  async roomBookings(term: Term, roomCodes: string[]): Promise<{ bookings: RoomBooking[]; roomsWithSchedule: string[] }> {
    const ttl = this.cfg.cacheMinutes * 60 * 1000;
    const perRoom = await mapWithConcurrency(roomCodes, this.cfg.maxConcurrency, async (roomCode) => {
      const raw = await this.entity(
        "jadual_ruang",
        { sesi: term.academicSession, semester: String(term.semester), kod_ruang: roomCode },
        ttl,
      );
      return parseRoomSchedule(raw, roomCode, this.cfg.slotHourOffset);
    });
    const bookings = perRoom.flat();
    const roomsWithSchedule = roomCodes.filter((_, i) => perRoom[i].length > 0);
    return { bookings, roomsWithSchedule };
  }

  // ---------------------------------------------------------------- sign-in (UNVERIFIED)

  /**
   * TTMS "authentication" entity. The response format has never been observed
   * (docs/ttms-api-investigation.md, section A), so the parser accepts the
   * likely field names and refuses anything else. The password travels in the
   * query string over plain HTTP, which is why config refuses this mode unless
   * TTMS_ALLOW_INSECURE_LOGIN=true. Never cached, never logged.
   */
  async authenticate(utmId: string, password: string): Promise<{ sessionId: string; fullName: string | null } | null> {
    if (!this.cfg.allowInsecureLogin) throw new TtmsError("TTMS sign-in is disabled (TTMS_ALLOW_INSECURE_LOGIN is not true).");
    const url = new URL(this.cfg.baseUrl);
    url.searchParams.set("entity", "authentication");
    url.searchParams.set("login", utmId);
    url.searchParams.set("password", password);
    const text = await this.fetchText(url, "sign-in");
    const record = firstRecord(tryParseJson(text));
    const sessionId = pickString(record, ["session_id", "sessionid", "sid"]);
    if (!sessionId) return null;
    return { sessionId, fullName: pickString(record, ["nama", "full_name", "name", "nama_penuh"]) };
  }

  /**
   * auth-admin.php?session_id=... turns a valid user session into an admin
   * session. Returns null when TTMS refuses. Response format UNVERIFIED.
   */
  async adminSession(sessionId: string): Promise<string | null> {
    const url = new URL(this.cfg.authAdminUrl);
    url.searchParams.set("session_id", sessionId);
    const text = (await this.fetchText(url, "admin check")).trim();
    const parsed = tryParseJson(text);
    if (parsed !== undefined) {
      const record = firstRecord(parsed);
      return pickString(record, ["admin_session_id", "session_id", "sessionid"]);
    }
    // A bare token is accepted; obvious refusals are not.
    if (/^[A-Za-z0-9._-]{8,}$/.test(text) && !/^(false|null|error|invalid)/i.test(text)) return text;
    return null;
  }

  // ---------------------------------------------------------------- plumbing

  private async entity(entity: AllowedEntity, params: Record<string, string>, ttlMs: number): Promise<unknown> {
    if (!(ALLOWED_ENTITIES as readonly string[]).includes(entity)) {
      throw new TtmsError(`TTMS entity "${entity}" is not on the allow-list.`);
    }
    const url = new URL(this.cfg.baseUrl);
    url.searchParams.set("entity", entity);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const key = url.toString();

    const hit = this.cache.get(key);
    if (hit && hit.expires > this.now()) return hit.value;

    const text = await this.fetchText(url, entity);
    const value = tryParseJson(text);
    if (value === undefined) {
      throw new TtmsError(`TTMS returned its help page instead of data for "${entity}". Check the parameters.`);
    }
    if (ttlMs > 0) this.cache.set(key, { expires: this.now() + ttlMs, value });
    return value;
  }

  private async fetchText(url: URL, what: string): Promise<string> {
    let res: Response;
    try {
      res = await this.fetchImpl(url, { signal: AbortSignal.timeout(this.cfg.timeoutMs) });
    } catch {
      // The URL may hold a password, so it is never included in the message.
      throw new TtmsError(`TTMS could not be reached for ${what} (network error or timeout).`);
    }
    if (!res.ok) throw new TtmsError(`TTMS answered ${res.status} for ${what}.`);
    return res.text();
  }
}

// ==================================================================== parsers
// Exported so they can be unit-tested against recorded TTMS responses.

export function parseSemesters(raw: unknown): Semester[] {
  const list = requireArray(raw, "sesisemester");
  const out: Semester[] = [];
  for (const item of list) {
    if (!isObject(item)) continue;
    const sesi = typeof item.sesi === "string" ? item.sesi.trim() : "";
    const semester = Number(item.semester);
    if (!/^\d{4}\/\d{4}$/.test(sesi) || ![1, 2, 3].includes(semester)) continue;
    out.push({
      academicSession: sesi,
      semester,
      label: semesterLabel(sesi, semester),
      startDate: isDate(item.tarikh_mula) ? item.tarikh_mula : undefined,
      endDate: isDate(item.tarikh_tamat) ? item.tarikh_tamat : undefined,
    });
  }
  if (out.length === 0) throw new TtmsError("TTMS returned no usable semesters.");
  return out;
}

export function parseRooms(raw: unknown, prefixes: string[]): Room[] {
  const list = requireArray(raw, "ruang");
  const rooms: Room[] = [];
  for (const item of list) {
    if (!isObject(item) || typeof item.kod_ruang !== "string") continue;
    const code = item.kod_ruang.trim().toUpperCase();
    // Real rooms look like N28-105-01; this also drops entries such as "MID-TERM EXAM".
    if (!/^[A-Z0-9]+-[A-Z0-9]+(-[A-Z0-9]+)*$/.test(code) || code.length > 15) continue;
    if (prefixes.length > 0 && !prefixes.some((p) => code.startsWith(p.toUpperCase()))) continue;
    const name = cleanText(item.nama_ruang) ?? code;
    const short = cleanText(item.nama_ruang_singkatan);
    const capacity = Number(item.kapasiti);
    rooms.push({
      roomCode: code,
      roomName: (short && short !== name ? `${short} - ${name}` : name).slice(0, 60),
      buildingBlock: code.split("-")[0],
      roomType: roomTypeFromJenis(item.jenis),
      capacity: Number.isFinite(capacity) && capacity > 0 ? capacity : null,
    });
  }
  return rooms;
}

export function parseCourses(raw: unknown): CourseInput[] {
  const list = requireArray(raw, "subjek");
  const out: CourseInput[] = [];
  for (const item of list) {
    if (!isObject(item) || typeof item.kod_subjek !== "string") continue;
    const code = item.kod_subjek.trim().toUpperCase();
    const name = cleanText(item.nama_subjek);
    if (!/^[A-Z]{3,4}\d{4}$/.test(code) || !name) continue;
    out.push({ courseCode: code, courseName: name, creditHours: creditHoursFromCode(code) });
  }
  return out;
}

/**
 * jadual_ruang has one record per room, day and slot, with no duration.
 * Consecutive slots of the same class or event are merged into one booking.
 * Slot n is assumed to run from (n + offset):00 to (n + offset + 1):00;
 * this is the unconfirmed hypothesis in the investigation document.
 */
export function parseRoomSchedule(raw: unknown, roomCode: string, slotHourOffset: number): RoomBooking[] {
  const list = requireArray(raw, "jadual_ruang");
  if (list.length > 0 && list.every((x) => x === null)) {
    throw new TtmsError(`TTMS returned an empty placeholder for room ${roomCode}.`);
  }

  interface Cell {
    day: DayCode;
    slot: number;
    kind: "class" | "event";
    courseCode: string | null;
    section: string | null;
    from: string | null;
    to: string | null;
  }
  const cells: Cell[] = [];
  for (const item of list) {
    if (!isObject(item)) continue;
    const day = TTMS_DAY[Number(item.hari)];
    const slot = Number(item.masa);
    if (!day || !Number.isInteger(slot) || slot < 1 || slot > 16) continue;
    const subjek = isObject(item.subjek) ? item.subjek : null;
    const courseCode = subjek && typeof subjek.kod_subjek === "string" ? subjek.kod_subjek.trim().toUpperCase() : null;
    const section = subjek && subjek.seksyen !== null && subjek.seksyen !== undefined ? String(subjek.seksyen).trim() : null;
    cells.push({
      day,
      slot,
      kind: courseCode ? "class" : "event",
      courseCode,
      section: courseCode ? section : null,
      from: isDate(item.tarikh_mula) ? item.tarikh_mula : null,
      to: isDate(item.tarikh_tamat) ? item.tarikh_tamat : null,
    });
  }

  const groups = new Map<string, Cell[]>();
  for (const c of cells) {
    const key = [c.day, c.kind, c.courseCode, c.section, c.from, c.to].join("|");
    const g = groups.get(key);
    if (g) g.push(c);
    else groups.set(key, [c]);
  }

  const hh = (n: number) => `${String(n).padStart(2, "0")}:00`;
  const bookings: RoomBooking[] = [];
  for (const group of groups.values()) {
    const slots = [...new Set(group.map((c) => c.slot))].sort((a, b) => a - b);
    let runStart = slots[0];
    let prev = slots[0];
    const flush = (first: number, last: number) => {
      const c = group[0];
      bookings.push({
        roomCode,
        dayOfWeek: c.day,
        startTime: hh(first + slotHourOffset),
        endTime: hh(last + slotHourOffset + 1),
        kind: c.kind,
        courseCode: c.courseCode,
        sectionNumber: c.section,
        validFrom: c.from,
        validTo: c.to,
      });
    };
    for (const s of slots.slice(1)) {
      if (s !== prev + 1) {
        flush(runStart, prev);
        runStart = s;
      }
      prev = s;
    }
    flush(runStart, prev);
  }
  const dayIndex = (d: DayCode) => DAY_CODES.indexOf(d);
  return bookings.sort((a, b) => dayIndex(a.dayOfWeek) - dayIndex(b.dayOfWeek) || a.startTime.localeCompare(b.startTime));
}

// ==================================================================== helpers

function requireArray(raw: unknown, entity: string): unknown[] {
  if (!Array.isArray(raw)) throw new TtmsError(`TTMS returned an unexpected response for "${entity}".`);
  return raw;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isDate(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
}

function cleanText(v: unknown): string | null {
  if (typeof v !== "string") return null;
  // Some TTMS text is not valid UTF-8; drop replacement characters and control codes.
  const s = v.replace(/[�\u0000-\u001F]/g, "").replace(/\s+/g, " ").trim();
  return s.length > 0 ? s : null;
}

function roomTypeFromJenis(jenis: unknown): string {
  switch (typeof jenis === "string" ? jenis.trim() : "") {
    case "Makmal":
      return "Lab";
    case "Bilik Kuliah":
      return "Lecture Room";
    case "Dewan Kuliah":
      return "Lecture Hall";
    case "Dewan Serbaguna":
      return "Hall";
    case "Bilik Tutorial":
      return "Tutorial Room";
    default:
      return "Unknown";
  }
}

function tryParseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function firstRecord(v: unknown): Record<string, unknown> | null {
  if (Array.isArray(v)) return isObject(v[0]) ? v[0] : null;
  return isObject(v) ? v : null;
}

function pickString(record: Record<string, unknown> | null, keys: string[]): string | null {
  if (!record) return null;
  for (const k of keys) {
    const v = record[k];
    if ((typeof v === "string" && v.trim()) || typeof v === "number") return String(v).trim();
  }
  return null;
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}
