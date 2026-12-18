import { Router } from "express";
import { authOf, requireAuth, requireRole } from "../middleware/auth.js";
import type { TimetableRepository } from "../repositories/timetableRepository.js";
import type { UserRepository } from "../repositories/userRepository.js";
import type { AuthService } from "../services/authService.js";
import type { DataService } from "../services/dataService.js";
import { lecturerNameFromId } from "../services/ttmsTimetables.js";
import { dayFromQuery, queryString, termFromQuery } from "../utils/validation.js";

/** UC02/UC03/UC06 data for Students and Lecturers: GET /api/timetable?session=&semester= */
export function timetableRoutes(auth: AuthService, data: DataService, timetables: TimetableRepository): Router {
  const router = Router();
  router.use(requireAuth(auth), requireRole("Student", "Lecturer"));

  router.get("/", async (req, res) => {
    const { user } = authOf(req);
    const term = await termFromQuery(req, () => data.defaultTerm());
    if (data.ttmsTimetables) {
      const entries = await data.personalFromTtms(user, term);
      res.json({ data: { ...term, entries }, meta: data.meta("ttms") });
      return;
    }
    const entries =
      user.role === "Student"
        ? await timetables.forStudent(user.userId, term)
        : await timetables.forLecturer(user.userId, term);
    res.json({ data: { ...term, entries }, meta: data.meta("database") });
  });

  return router;
}

/** UC03/UC04/UC06 faculty-wide data for the Administrator. */
export function facultyRoutes(
  auth: AuthService,
  data: DataService,
  timetables: TimetableRepository,
  users: UserRepository,
): Router {
  const router = Router();
  router.use(requireAuth(auth), requireRole("Admin"));

  // GET /api/faculty/timetable?session=&semester=&courseCode=&lecturerId=&day=
  router.get("/timetable", async (req, res) => {
    const term = await termFromQuery(req, () => data.defaultTerm());
    if (data.ttmsTimetables) {
      const courseCode = queryString(req, "courseCode")?.toUpperCase();
      const lecturer = lecturerNameFromId(queryString(req, "lecturerId") ?? "")?.toUpperCase();
      const day = dayFromQuery(req);
      const all = await data.fromTtms((tt) => tt.forFaculty(term));
      const entries = all.filter(
        (e) =>
          (!courseCode || e.courseCode.toUpperCase().includes(courseCode)) &&
          (!lecturer || (e.lecturerName ?? "").toUpperCase().split(", ").includes(lecturer)) &&
          (!day || e.dayOfWeek === day),
      );
      res.json({ data: { ...term, entries }, meta: data.meta("ttms") });
      return;
    }
    const entries = await timetables.forFaculty(term, {
      courseCode: queryString(req, "courseCode"),
      lecturerId: queryString(req, "lecturerId"),
      day: dayFromQuery(req),
    });
    res.json({ data: { ...term, entries }, meta: data.meta("database") });
  });

  // GET /api/faculty/lecturers?session=&semester=  (filter options)
  router.get("/lecturers", async (req, res) => {
    const term = await termFromQuery(req, () => data.defaultTerm());
    if (data.ttmsTimetables) {
      res.json({ data: await data.fromTtms((tt) => tt.lecturers(term)), meta: data.meta("ttms") });
      return;
    }
    res.json({ data: await users.listLecturers(term), meta: data.meta("database") });
  });

  return router;
}
