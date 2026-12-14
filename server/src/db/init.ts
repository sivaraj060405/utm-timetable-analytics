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
 *  2. if the USER table is empty, runs database/seed.postgres.sql
 *     (INSERT ... ON CONFLICT DO NOTHING inside a transaction).
 * Two serverless instances starting together cannot duplicate rows.
 */
export async function initDatabase(db: SqlClient, options: InitOptions): Promise<InitResult> {
  await db.exec(readSql(options.schemaFile));
  let users = await countUsers(db);
  let seeded = false;
  if (users === 0) {
    await db.exec(readSql(options.seedFile));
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

function readSql(file: string): string {
  if (!fs.existsSync(file)) throw new Error(`SQL file not found: ${file}`);
  return fs.readFileSync(file, "utf8");
}
