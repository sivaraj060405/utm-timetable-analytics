/**
 * PostgreSQL access for the whole server.
 *  - DATABASE_URL set (Neon in production, or any PostgreSQL): node-postgres Pool.
 *  - DATABASE_URL empty (local development): PGlite, a full PostgreSQL that runs
 *    inside Node and stores its data in database/.pglite. Nothing to install.
 * Both speak the same SQL, so repositories are written once with $1, $2 ... parameters.
 */
import fs from "node:fs";
import type { AppConfig } from "../config.js";

export type Row = Record<string, unknown>;

export interface SqlClient {
  readonly kind: "postgres" | "pglite";
  /** One parameterised statement; returns its rows. */
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  /** One parameterised statement; returns the number of affected rows. */
  execute(sql: string, params?: unknown[]): Promise<number>;
  /** A script of several statements without parameters (schema and seed files). */
  exec(script: string): Promise<void>;
  close(): Promise<void>;
}

// PostgreSQL type OIDs whose default JavaScript conversion we override, so pg and
// PGlite return the same values: timestamps stay as 'YYYY-MM-DD HH:MM:SS' text
// (always UTC in this app), NUMERIC and BIGINT become numbers.
const TIMESTAMP = 1114;
const TIMESTAMPTZ = 1184;
const NUMERIC = 1700;
const INT8 = 20;
const keepText = (v: string) => v;
const toNumber = (v: string) => Number(v);

export async function createSqlClient(config: AppConfig): Promise<SqlClient> {
  if (config.databaseUrl) return createPgClient(config.databaseUrl);
  if (config.isServerless) {
    throw new Error("DATABASE_URL is not set. Add a Neon PostgreSQL connection string in the Vercel project settings.");
  }
  return createPgliteClient(config.pgliteDir);
}

async function createPgClient(connectionString: string): Promise<SqlClient> {
  const pg = (await import("pg")).default;
  pg.types.setTypeParser(TIMESTAMP, keepText);
  pg.types.setTypeParser(TIMESTAMPTZ, keepText);
  pg.types.setTypeParser(NUMERIC, toNumber);
  pg.types.setTypeParser(INT8, toNumber);

  const local = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(connectionString);
  const pool = new pg.Pool({
    connectionString,
    // Neon requires TLS; a local PostgreSQL usually has none.
    ssl: local ? undefined : { rejectUnauthorized: true },
    // Serverless functions run many small instances: keep each pool small.
    max: 3,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on("error", (err) => console.error("[db] Idle PostgreSQL client error:", err.message));

  return {
    kind: "postgres",
    async query<T>(sql: string, params: unknown[] = []) {
      const result = await pool.query(sql, params);
      return result.rows as T[];
    },
    async execute(sql: string, params: unknown[] = []) {
      const result = await pool.query(sql, params);
      return result.rowCount ?? 0;
    },
    async exec(script: string) {
      await pool.query(script);
    },
    async close() {
      await pool.end();
    },
  };
}

async function createPgliteClient(dataDir: string): Promise<SqlClient> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (!dataDir.startsWith("memory://")) fs.mkdirSync(dataDir, { recursive: true });
  const db = new PGlite(dataDir, {
    parsers: { [TIMESTAMP]: keepText, [TIMESTAMPTZ]: keepText, [NUMERIC]: toNumber, [INT8]: toNumber },
  });
  await db.waitReady;

  return {
    kind: "pglite",
    async query<T>(sql: string, params: unknown[] = []) {
      const result = await db.query<T>(sql, params);
      return result.rows;
    },
    async execute(sql: string, params: unknown[] = []) {
      const result = await db.query(sql, params);
      return result.affectedRows ?? 0;
    },
    async exec(script: string) {
      await db.exec(script);
    },
    async close() {
      await db.close();
    },
  };
}
