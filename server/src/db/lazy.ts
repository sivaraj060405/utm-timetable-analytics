import type { SqlClient } from "./client.js";

export interface LazySqlClient extends SqlClient {
  /** Connects on first use; a failed connection is retried on the next call. */
  ready(): Promise<SqlClient>;
}

/**
 * A SqlClient that opens the real connection on first use. The Express app can
 * then be built synchronously (needed for serverless handlers) while the
 * database connects in the background of the first request.
 */
export function lazySqlClient(factory: () => Promise<SqlClient>): LazySqlClient {
  let pending: Promise<SqlClient> | null = null;
  let resolved: SqlClient | null = null;
  const ready = () => {
    pending ??= factory().then(
      (client) => (resolved = client),
      (err) => {
        pending = null;
        throw err;
      },
    );
    return pending;
  };
  return {
    get kind() {
      return resolved?.kind ?? "postgres";
    },
    ready,
    query: async (sql, params) => (await ready()).query(sql, params),
    execute: async (sql, params) => (await ready()).execute(sql, params),
    exec: async (script) => (await ready()).exec(script),
    close: async () => {
      if (pending) await (await pending).close();
      pending = null;
      resolved = null;
    },
  };
}
