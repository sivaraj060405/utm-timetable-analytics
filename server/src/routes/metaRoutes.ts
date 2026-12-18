import { Router } from "express";
import type { AppConfig } from "../config.js";
import type { LazySqlClient } from "../db/lazy.js";
import type { InitResult } from "../db/init.js";
import { authOf, requireAuth } from "../middleware/auth.js";
import type { AuthService } from "../services/authService.js";
import type { DataService } from "../services/dataService.js";

const TABLES = ["USER", "USER_SESSION", "COURSE", "COURSE_SECTION", "STUDENT_ENROLLMENT", "ROOM", "TIMETABLE_SLOT"] as const;

export function metaRoutes(
  config: AppConfig,
  db: LazySqlClient,
  init: () => Promise<InitResult>,
  auth: AuthService,
  data: DataService,
): Router {
  const router = Router();

  // GET /api/health: no sign-in needed. Confirms PostgreSQL is reachable and seeded.
  router.get("/health", async (req, res) => {
    // GET /api/health?ttms=1 also checks that this server can reach the UTM TTMS web service.
    if (req.query.ttms === "1") {
      const started = Date.now();
      try {
        const url = new URL(config.ttms.baseUrl);
        url.searchParams.set("entity", "sesisemester");
        const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
        const text = await r.text();
        let records = 0;
        try { records = (JSON.parse(text.replace(/^\uFEFF/, "")) as unknown[]).length; } catch { records = -1; }
        res.json({ data: { ttms: { reachable: r.ok && records > 0, httpStatus: r.status, records, ms: Date.now() - started } } });
      } catch (err) {
        res.json({ data: { ttms: { reachable: false, error: (err as Error).name, ms: Date.now() - started } } });
      }
      return;
    }
    try {
      await init();
      const client = await db.ready();
      const tables: Record<string, number> = {};
      for (const t of TABLES) {
        const rows = await client.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM "${t === "USER" ? "USER" : t.toLowerCase()}"`);
        tables[t] = Number(rows[0]?.n ?? 0);
      }
      res.json({
        data: {
          status: "ok",
          dataSource: config.dataSource,
          database: {
            engine: client.kind === "postgres" ? "PostgreSQL" : "PGlite (local PostgreSQL)",
            connected: true,
            seeded: tables.USER > 0 && tables.TIMETABLE_SLOT > 0,
            tables,
          },
        },
      });
    } catch (err) {
      const message = (err as Error).message ?? "";
      console.error("[health] Database check failed:", message);
      res.status(503).json({
        data: {
          status: "error",
          dataSource: config.dataSource,
          database: {
            connected: false,
            // Only our own configuration messages are shown; driver errors can contain host details.
            error: message.includes("DATABASE_URL") ? message : "Could not connect to the PostgreSQL database.",
          },
        },
      });
    }
  });

  // GET /api/semesters
  router.get("/semesters", requireAuth(auth), async (req, res) => {
    res.json(await data.semestersFor(authOf(req).user));
  });

  return router;
}
