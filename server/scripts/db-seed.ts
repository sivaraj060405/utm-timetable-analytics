// pnpm run db:seed          create the 7 tables and load the seed data if they are empty
// pnpm run db:seed --reset  drop the 7 tables first, then rebuild them from scratch
// Uses DATABASE_URL (e.g. Neon) when set, otherwise the local PGlite folder.
import { loadConfig } from "../src/config.js";
import { createSqlClient } from "../src/db/client.js";
import { initDatabase } from "../src/db/init.js";

const reset = process.argv.includes("--reset");
const config = loadConfig();
const db = await createSqlClient(config);
const target = config.databaseUrl ? "PostgreSQL (DATABASE_URL)" : `PGlite at ${config.pgliteDir}`;

if (reset) {
  await db.exec(
    'DROP TABLE IF EXISTS TIMETABLE_SLOT, STUDENT_ENROLLMENT, COURSE_SECTION, ROOM, COURSE, USER_SESSION, "USER" CASCADE;',
  );
  console.log(`Dropped the 7 tables in ${target}`);
}

const result = await initDatabase(db, { schemaFile: config.schemaFile, seedFile: config.seedFile });
console.log(result.seeded ? `Created tables and loaded seed data into ${target}` : `${target} already has data; nothing changed`);
for (const table of ['"USER"', "USER_SESSION", "COURSE", "COURSE_SECTION", "STUDENT_ENROLLMENT", "ROOM", "TIMETABLE_SLOT"]) {
  const rows = await db.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM ${table}`);
  console.log(`  ${table.replace(/"/g, "").padEnd(20)} ${rows[0].n} rows`);
}
await db.close();
