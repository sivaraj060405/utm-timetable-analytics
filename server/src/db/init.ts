import fs from "node:fs";
import type { SqlClient } from "./client.js";

export interface InitOptions {
  schemaFile: string;
  seedFile: string;
}

export interface InitResult {
  /** True when this call loaded the seed data into empty tables. */
  seeded: boolean;
  users: number;
}

/**
 * Idempotent database set-up, safe on every cold start:
 *  1. runs database/schema.postgres.sql (CREATE TABLE IF NOT EXISTS ...);
 *  2. runs database/seed.postgres.sql (INSERT ... ON CONFLICT DO NOTHING
 *     inside a transaction) when the USER table is empty, or when the slot
 *     named on the file's "-- seed-marker:" line is missing. The marker lets
 *     a newer seed add its new rows to a database seeded by an older one.
 * Two serverless instances starting together cannot duplicate rows.
 */
export async function initDatabase(db: SqlClient, options: InitOptions): Promise<InitResult> {
  await db.exec(readSql(options.schemaFile));
  let users = await countUsers(db);
  let seeded = false;
  const seedSql = readSql(options.seedFile);
  const marker = /^-- seed-marker:\s*(\S+)/m.exec(seedSql)?.[1];
  const markerMissing = marker ? !(await slotExists(db, marker)) : false;
  if (users === 0 || markerMissing) {
    await db.exec(seedSql);
    users = await countUsers(db);
    seeded = true;
  }
  return { seeded, users };
}

/** Wraps initDatabase so it runs once per process; a failed attempt is retried on the next call. */
export function createInitialiser(db: () => Promise<SqlClient>, options: InitOptions): () => Promise<InitResult> {
  let pending: Promise<InitResult> | null = null;
  return () => {
    pending ??= db()
      .then((client) => initDatabase(client, options))
      .catch((err) => {
        pending = null;
        throw err;
      });
    return pending;
  };
}

async function countUsers(db: SqlClient): Promise<number> {
  const rows = await db.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM "USER"');
  return Number(rows[0]?.n ?? 0);
}

async function slotExists(db: SqlClient, slotId: string): Promise<boolean> {
  const rows = await db.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM TIMETABLE_SLOT WHERE slot_id = $1", [slotId]);
  return Number(rows[0]?.n ?? 0) > 0;
}

function readSql(file: string): string {
  if (!fs.existsSync(file)) throw new Error(`SQL file not found: ${file}`);
  return fs.readFileSync(file, "utf8");
}
