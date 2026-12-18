import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import dotenv from "dotenv";
import type { DataSourceMode } from "./types.js";

/** Repository root. Works from server/src (tsx) and server/dist (compiled), which sit at the same depth. */
export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export interface TtmsConfig {
  baseUrl: string;
  authAdminUrl: string;
  /** TTMS login sends the password in the URL over plain HTTP. Off unless explicitly enabled. */
  allowInsecureLogin: boolean;
  facultyCode: string;
  roomCodePrefixes: string[];
  /** Slot n is assumed to start at (n + offset):00. Unconfirmed; see docs/ttms-api-investigation.md. */
  slotHourOffset: number;
  timeoutMs: number;
  cacheMinutes: number;
  maxConcurrency: number;
}

export interface AppConfig {
  port: number;
  host: string;
  isProduction: boolean;
  dataSource: DataSourceMode;
  /** PostgreSQL connection string (Neon in production). When empty, PGlite is used locally. */
  databaseUrl: string | null;
  /** Folder for the local PGlite database when DATABASE_URL is not set. */
  pgliteDir: string;
  /** True on Vercel, where a DATABASE_URL is required (the file system is read-only). */
  isServerless: boolean;
  schemaFile: string;
  seedFile: string;
  sessionSecret: string;
  sessionSecretGenerated: boolean;
  sessionTtlMinutes: number;
  rememberMeTtlDays: number;
  clientOrigins: string[];
  ttms: TtmsConfig;
}

export class ConfigError extends Error {}

function int(value: string | undefined, fallback: number, name: string, min = 1): number {
  if (value === undefined || value.trim() === "") return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min) throw new ConfigError(`${name} must be a whole number of at least ${min} (got "${value}").`);
  return n;
}

function bool(value: string | undefined): boolean {
  return ["1", "true", "yes", "on"].includes((value ?? "").trim().toLowerCase());
}

function list(value: string | undefined, fallback: string[]): string[] {
  if (!value) return fallback;
  return value.split(",").map((s) => s.trim()).filter(Boolean);
}

/** Loads the root .env file (if present) and validates every setting. */
export function loadConfig(env: NodeJS.ProcessEnv = loadDotEnv()): AppConfig {
  const isProduction = env.NODE_ENV === "production" && !env.VITEST;

  // On Vercel the live system uses UTM TTMS unless told otherwise; locally the offline database is the default.
  const dataSource = (env.DATA_SOURCE ?? (env.VERCEL ? "ttms" : "database")).trim().toLowerCase();
  if (dataSource !== "database" && dataSource !== "ttms" && dataSource !== "hybrid") {
    throw new ConfigError(`DATA_SOURCE must be "database", "hybrid" or "ttms" (got "${env.DATA_SOURCE}").`);
  }

  let sessionSecret = env.JWT_OR_SESSION_SECRET?.trim() ?? "";
  let sessionSecretGenerated = false;
  if (sessionSecret.length < 32 || sessionSecret.startsWith("change-me")) {
    // On Vercel each serverless instance would invent its own secret and reject
    // the others' tokens, so a real secret is mandatory there too.
    if (isProduction || env.VERCEL) {
      throw new ConfigError("JWT_OR_SESSION_SECRET must be set to a random value of at least 32 characters in production.");
    }
    sessionSecret = randomBytes(32).toString("hex");
    sessionSecretGenerated = true;
  }

  const ttms: TtmsConfig = {
    baseUrl: env.TTMS_BASE_URL?.trim() || "http://web.fc.utm.my/ttms/web_man_webservice_json.cgi",
    authAdminUrl: env.TTMS_AUTH_ADMIN_URL?.trim() || "http://web.fc.utm.my/ttms/auth-admin.php",
    // TTMS only offers sign-in over plain HTTP. DATA_SOURCE=ttms needs it, so it is on unless explicitly turned off.
    allowInsecureLogin: env.TTMS_ALLOW_INSECURE_LOGIN === undefined ? dataSource === "ttms" : bool(env.TTMS_ALLOW_INSECURE_LOGIN),
    facultyCode: env.TTMS_FACULTY_CODE?.trim() || "FSKSM",
    roomCodePrefixes: list(env.TTMS_ROOM_CODE_PREFIXES, ["N28-", "N28A-"]),
    slotHourOffset: int(env.TTMS_SLOT_HOUR_OFFSET, 6, "TTMS_SLOT_HOUR_OFFSET", 0),
    timeoutMs: int(env.TTMS_TIMEOUT_MS, 10000, "TTMS_TIMEOUT_MS"),
    cacheMinutes: int(env.TTMS_CACHE_MINUTES, 360, "TTMS_CACHE_MINUTES", 0),
    maxConcurrency: int(env.TTMS_MAX_CONCURRENCY, 12, "TTMS_MAX_CONCURRENCY"),
  };

  if (dataSource === "ttms" && !ttms.allowInsecureLogin) {
    throw new ConfigError(
      'DATA_SOURCE=ttms signs users in through the TTMS "authentication" entity, which sends the password in the URL ' +
        "over plain HTTP. Set TTMS_ALLOW_INSECURE_LOGIN=true to accept that risk, or use DATA_SOURCE=hybrid " +
        "(live TTMS rooms and semesters, local database sign-in).",
    );
  }

  // "memory://" keeps PGlite in memory (used by tests).
  const resolve = (p: string) => (p.startsWith("memory://") || path.isAbsolute(p) ? p : path.resolve(PROJECT_ROOT, p));

  return {
    port: int(env.PORT, 4000, "PORT"),
    host: env.HOST?.trim() || "127.0.0.1",
    isProduction,
    dataSource,
    databaseUrl: env.DATABASE_URL?.trim() || env.POSTGRES_URL?.trim() || null,
    pgliteDir: resolve(env.PGLITE_DIR?.trim() || "database/.pglite"),
    isServerless: Boolean(env.VERCEL),
    schemaFile: resolve("database/schema.postgres.sql"),
    seedFile: resolve("database/seed.postgres.sql"),
    sessionSecret,
    sessionSecretGenerated,
    sessionTtlMinutes: int(env.SESSION_TTL_MINUTES, 120, "SESSION_TTL_MINUTES"),
    rememberMeTtlDays: int(env.REMEMBER_ME_TTL_DAYS, 7, "REMEMBER_ME_TTL_DAYS"),
    clientOrigins: list(env.CLIENT_ORIGIN, ["http://localhost:5173", "http://127.0.0.1:5173"]),
    ttms,
  };
}

function loadDotEnv(): NodeJS.ProcessEnv {
  dotenv.config({ path: path.join(PROJECT_ROOT, ".env"), quiet: true });
  return process.env;
}
