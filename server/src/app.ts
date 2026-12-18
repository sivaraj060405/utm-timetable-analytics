import fs from "node:fs";
import path from "node:path";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import { PROJECT_ROOT, type AppConfig } from "./config.js";
import type { LazySqlClient } from "./db/lazy.js";
import type { InitResult } from "./db/init.js";
import { errorHandler, HttpError, notFound } from "./middleware/errors.js";
import { LoginAttemptLimiter } from "./middleware/rateLimit.js";
import { CourseRepository } from "./repositories/courseRepository.js";
import { RoomRepository } from "./repositories/roomRepository.js";
import { SessionRepository } from "./repositories/sessionRepository.js";
import { TimetableRepository } from "./repositories/timetableRepository.js";
import { UserRepository } from "./repositories/userRepository.js";
import { authRoutes } from "./routes/authRoutes.js";
import { lookupRoutes } from "./routes/lookupRoutes.js";
import { metaRoutes } from "./routes/metaRoutes.js";
import { roomRoutes } from "./routes/roomRoutes.js";
import { facultyRoutes, timetableRoutes } from "./routes/timetableRoutes.js";
import { AuthService } from "./services/authService.js";
import { DataService } from "./services/dataService.js";
import type { TtmsClient } from "./services/ttmsProxy.js";

export interface AppDependencies {
  config: AppConfig;
  /** Connects on first use, so the app can be created synchronously (serverless). */
  db: LazySqlClient;
  /** Creates the tables and loads the seed data once, if needed (see db/init.ts). */
  init: () => Promise<InitResult>;
  ttms: TtmsClient | null;
  now?: () => Date;
}

export interface CreatedApp {
  app: Express;
  auth: AuthService;
  data: DataService;
}

export function createApp({ config, db, init, ttms, now }: AppDependencies): CreatedApp {
  const users = new UserRepository(db);
  const sessions = new SessionRepository(db);
  const timetables = new TimetableRepository(db);
  const rooms = new RoomRepository(db);
  const courses = new CourseRepository(db);

  const auth = new AuthService(config, users, sessions, ttms, now);
  const data = new DataService(config, timetables, rooms, courses, ttms, now);

  const app = express();
  app.disable("x-powered-by");

  app.use(securityHeaders);
  app.use(
    "/api",
    cors({
      origin: config.clientOrigins,
      methods: ["GET", "POST"],
      allowedHeaders: ["Authorization", "Content-Type"],
      maxAge: 600,
    }),
  );
  app.use("/api", express.json({ limit: "20kb" }));
  app.use("/api", noStore);

  // Every API call except /health waits until the database is created and seeded.
  app.use("/api", async (req: Request, _res: Response, next: NextFunction) => {
    if (req.path === "/health") return next();
    try {
      await init();
    } catch (err) {
      console.error("[db] Initialisation failed:", (err as Error).message);
      throw new HttpError(503, "DATABASE_UNAVAILABLE", "The timetable database is not available right now. Please try again shortly.");
    }
    next();
  });

  app.use("/api", metaRoutes(config, db, init, auth, data));
  app.use("/api/auth", authRoutes(auth, new LoginAttemptLimiter()));
  app.use("/api/timetable", timetableRoutes(auth, data, timetables));
  app.use("/api/faculty", facultyRoutes(auth, data, timetables, users));
  app.use("/api/lookup", lookupRoutes(auth, data, timetables, users, rooms));
  app.use("/api/rooms", roomRoutes(auth, data));
  app.use("/api", notFound);

  // Production: serve the built React app (pnpm run build) from the same origin.
  const clientDist = path.join(PROJECT_ROOT, "dist");
  if (fs.existsSync(path.join(clientDist, "index.html"))) {
    app.use(express.static(clientDist, { index: false, maxAge: "1h" }));
    app.get(/^\/(?!api(\/|$)).*/, (_req, res) => res.sendFile(path.join(clientDist, "index.html")));
  }

  app.use(errorHandler);
  return { app, auth, data };
}

function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
}

/** Timetable data is personal: browsers and proxies must not keep copies. */
function noStore(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader("Cache-Control", "no-store");
  next();
}
