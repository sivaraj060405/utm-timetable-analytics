import express, { type Express, type Request, type Response } from "express";
import { createApp, type CreatedApp } from "./app.js";
import { ConfigError, loadConfig, type AppConfig } from "./config.js";
import { createSqlClient } from "./db/client.js";
import { createInitialiser } from "./db/init.js";
import { lazySqlClient, type LazySqlClient } from "./db/lazy.js";
import { ttmsCacheStore } from "./repositories/ttmsCacheRepository.js";
import { TtmsClient } from "./services/ttmsProxy.js";

export interface Bootstrapped extends CreatedApp {
  config: AppConfig;
  db: LazySqlClient;
  init: ReturnType<typeof createInitialiser>;
}

/** Builds every server part from the environment. Used by the local server, Vercel and scripts. */
export function bootstrap(env?: NodeJS.ProcessEnv): Bootstrapped {
  const config = env ? loadConfig(env) : loadConfig();
  const db = lazySqlClient(() => createSqlClient(config));
  const init = createInitialiser(() => db.ready(), { schemaFile: config.schemaFile, seedFile: config.seedFile });
  const ttms =
    config.dataSource === "database" ? null : new TtmsClient(config.ttms, undefined, undefined, ttmsCacheStore(db));
  const created = createApp({ config, db, init, ttms });
  return { ...created, config, db, init };
}

/**
 * Vercel entry point helper. A configuration mistake (for example a missing
 * JWT_OR_SESSION_SECRET) becomes a clear JSON error on every /api call instead
 * of a crashed function.
 */
export function createServerlessApp(): Express {
  try {
    return bootstrap().app;
  } catch (err) {
    const message = err instanceof ConfigError ? err.message : "The server could not start.";
    console.error("[server] Startup failed:", (err as Error).message);
    const app = express();
    app.use((_req: Request, res: Response) => {
      res.status(503).json({ error: { code: "SERVER_MISCONFIGURED", message } });
    });
    return app;
  }
}
