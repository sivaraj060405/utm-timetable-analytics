import { Router } from "express";
import { authOf, requireAuth } from "../middleware/auth.js";
import type { AuthService } from "../services/authService.js";
import type { DataService } from "../services/dataService.js";
import { termFromQuery } from "../utils/validation.js";

/** UC07 (all roles) and UC08 (Administrator) raw room data. */
export function roomRoutes(auth: AuthService, data: DataService): Router {
  const router = Router();
  router.use(requireAuth(auth));

  // GET /api/rooms
  router.get("/", async (_req, res) => {
    const result = await data.rooms();
    res.json(result);
  });

  // GET /api/rooms/bookings?session=&semester=
  // Lecturer names are only included for the Administrator.
  router.get("/bookings", async (req, res) => {
    const term = await termFromQuery(req, () => data.defaultTerm());
    const result = await data.roomBookings(term, authOf(req).user.role === "Admin");
    res.json(result);
  });

  return router;
}
