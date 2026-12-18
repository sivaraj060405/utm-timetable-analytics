// Local server: `pnpm run dev` (with Vite) or `pnpm start` (after `pnpm run build`).
import { bootstrap } from "./bootstrap.js";
import { ConfigError } from "./config.js";

async function main(): Promise<void> {
  let parts;
  try {
    parts = bootstrap();
  } catch (err) {
    if (err instanceof ConfigError) {
      console.error(`[server] Configuration error: ${err.message}`);
      process.exit(1);
    }
    throw err;
  }
  const { app, auth, data, config, db, init } = parts;

  if (config.sessionSecretGenerated) {
    console.warn("[server] JWT_OR_SESSION_SECRET is not set; using a random secret. Sessions end when the server restarts.");
  }

  try {
    const result = await init();
    const where = config.databaseUrl ? "PostgreSQL (DATABASE_URL)" : `PGlite at ${config.pgliteDir}`;
    console.log(`[server] Database ready: ${where}${result.seeded ? " - tables created and seed data loaded" : ""}`);
  } catch (err) {
    console.error(`[server] Database could not be prepared: ${(err as Error).message}`);
    process.exit(1);
  }

  const expired = await auth.expireOverdueSessions();
  if (expired > 0) console.log(`[server] Marked ${expired} overdue session(s) as Expired`);
  setInterval(() => void auth.expireOverdueSessions().catch(() => undefined), 5 * 60 * 1000).unref();

  if (data.live) {
    console.log(
      `[server] DATA_SOURCE=${config.dataSource}: ${config.dataSource === "ttms" ? "sign-in, timetables and rooms" : "rooms and semesters"} come live from ${config.ttms.baseUrl}`,
    );
    data
      .syncCatalogue()
      .then((r) => console.log(`[server] Cached ${r.rooms} TTMS rooms and ${r.courses} courses into the database`))
      .catch((err: Error) => console.warn(`[server] TTMS catalogue sync skipped: ${err.message}`));
  }

  const server = app.listen(config.port, config.host, () => {
    console.log(`[server] API listening on http://${config.host}:${config.port}/api (DATA_SOURCE=${config.dataSource})`);
  });

  const shutdown = () => {
    server.close(() => {
      void db.close().finally(() => process.exit(0));
    });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

void main();
