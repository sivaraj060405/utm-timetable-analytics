import { Router } from "express";
import { authOf, requireAuth } from "../middleware/auth.js";
import { HttpError } from "../middleware/errors.js";
import type { RoomRepository } from "../repositories/roomRepository.js";
import type { TimetableRepository } from "../repositories/timetableRepository.js";
import { toPerson, type UserRepository } from "../repositories/userRepository.js";
import type { AuthService } from "../services/authService.js";
import { staffNoOf, type DataService } from "../services/dataService.js";
import { lecturerNameFromId } from "../services/ttmsTimetables.js";
import type { PersonSummary, Role } from "../types.js";
import { queryString, termFromQuery } from "../utils/validation.js";

const STUDENT_PRIVATE = "Only the Academic Office can view another student's timetable.";

/**
 * UC10 View Venue Timetable and UC11 View Other User's Timetable.
 * Access follows UTM TTMS: every signed-in user can see any venue and any
 * lecturer's timetable; a student's timetable is visible only to that
 * student and to the Administrator.
 * With DATA_SOURCE=ttms, lecturers come from the TTMS section list of the
 * current term (identified by name) and students are those who have signed
 * in to this system with their TTMS account.
 */
export function lookupRoutes(
  auth: AuthService,
  data: DataService,
  timetables: TimetableRepository,
  users: UserRepository,
  rooms: RoomRepository,
): Router {
  const router = Router();
  router.use(requireAuth(auth));

  // GET /api/lookup/people?q=&type=lecturer|student|all
  router.get("/people", async (req, res) => {
    const { user } = authOf(req);
    const type = (queryString(req, "type") ?? "lecturer").toLowerCase();
    if (!["lecturer", "student", "all"].includes(type)) {
      throw new HttpError(400, "BAD_REQUEST", "type must be lecturer, student or all.");
    }
    const isAdmin = user.role === "Admin";
    if (type === "student" && !isAdmin) throw new HttpError(403, "FORBIDDEN", STUDENT_PRIVATE);
    const search = (queryString(req, "q") ?? "").slice(0, 60);

    if (data.ttmsTimetables) {
      const out: PersonSummary[] = [];
      if (type !== "student") {
        const term = await data.defaultTerm();
        const text = search.trim().toUpperCase();
        const lecturers = await data.fromTtms((tt) => tt.lecturers(term));
        for (const l of lecturers) {
          if (!text || l.fullName.toUpperCase().includes(text)) {
            out.push({ userId: l.lecturerId, utmId: "", fullName: l.fullName, role: "Lecturer" });
          }
        }
      }
      if (isAdmin && type !== "lecturer") out.push(...(await users.people(["Student"], search, true)));
      res.json({ data: out, meta: data.meta("ttms") });
      return;
    }

    const roles: Role[] = type === "lecturer" ? ["Lecturer"] : type === "student" ? ["Student"] : isAdmin ? ["Lecturer", "Student"] : ["Lecturer"];
    res.json({ data: await users.people(roles, search), meta: data.meta("database") });
  });

  // GET /api/lookup/people/:userId/timetable?session=&semester=
  router.get("/people/:userId/timetable", async (req, res) => {
    const { user } = authOf(req);
    const id = String(req.params.userId).slice(0, 200);

    if (data.ttmsTimetables) {
      const term = await termFromQuery(req, () => data.defaultTerm());
      const lecturerName = lecturerNameFromId(id);
      if (lecturerName) {
        const entries = await data.fromTtms((tt) => tt.forLecturerName(lecturerName, term));
        const person: PersonSummary = { userId: id, utmId: "", fullName: lecturerName, role: "Lecturer" };
        res.json({ data: { ...term, person, entries }, meta: data.meta("ttms") });
        return;
      }
      const target = await users.findById(id);
      if (!target || target.role === "Admin") throw new HttpError(404, "NOT_FOUND", "No timetable was found for this person.");
      if (target.role === "Student" && user.role !== "Admin" && user.userId !== target.user_id) {
        throw new HttpError(403, "FORBIDDEN", STUDENT_PRIVATE);
      }
      const staffNo = staffNoOf({ userId: target.user_id, role: target.role });
      const entries = await data.fromTtms((tt) =>
        target.role === "Student"
          ? tt.forStudent(target.matric_or_staff_no, term)
          : staffNo
            ? tt.forLecturer(staffNo, term)
            : tt.forLecturerName(target.full_name, term),
      );
      res.json({ data: { ...term, person: toPerson(target), entries }, meta: data.meta("ttms") });
      return;
    }

    const target = await users.findById(id);
    if (!target || target.role === "Admin") throw new HttpError(404, "NOT_FOUND", "No timetable was found for this person.");
    if (target.role === "Student" && user.role !== "Admin" && user.userId !== target.user_id) {
      throw new HttpError(403, "FORBIDDEN", STUDENT_PRIVATE);
    }
    const term = await termFromQuery(req, () => data.defaultTerm());
    const entries =
      target.role === "Student"
        ? await timetables.forStudent(target.user_id, term)
        : await timetables.forLecturer(target.user_id, term);
    res.json({ data: { ...term, person: toPerson(target), entries }, meta: data.meta("database") });
  });

  // GET /api/lookup/venues/:roomCode/timetable?session=&semester=
  router.get("/venues/:roomCode/timetable", async (req, res) => {
    const code = String(req.params.roomCode).slice(0, 15).toUpperCase();
    if (data.ttmsTimetables) {
      const term = await termFromQuery(req, () => data.defaultTerm());
      const room = (await data.fromTtms((_tt, ttms) => ttms.rooms())).find((r) => r.roomCode === code);
      if (!room) throw new HttpError(404, "NOT_FOUND", "This venue was not found.");
      const entries = await data.fromTtms((tt) => tt.forRoom(room.roomCode, term));
      res.json({ data: { ...term, room, entries }, meta: data.meta("ttms") });
      return;
    }
    const room = await rooms.findByCode(code);
    if (!room) throw new HttpError(404, "NOT_FOUND", "This venue was not found.");
    const term = await termFromQuery(req, () => data.defaultTerm());
    const entries = await timetables.forRoom(room.roomCode, term);
    res.json({ data: { ...term, room, entries }, meta: data.meta("database") });
  });

  return router;
}
