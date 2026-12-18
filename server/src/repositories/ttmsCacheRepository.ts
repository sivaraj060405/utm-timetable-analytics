import type { SqlClient } from "../db/client.js";
import type { TtmsCacheStore } from "../services/ttmsProxy.js";

/**
 * TTMS_CACHE: the last answer received for each public TTMS request.
 * Keeps the pages fast (one TTMS call per room is slow) and lets the app keep
 * working with the last known data when TTMS is down. Sign-in requests and
 * passwords are never stored.
 */
export function ttmsCacheStore(db: SqlClient): TtmsCacheStore {
  return {
    async get(key) {
      const rows = await db.query<{ body: string; fetched_ms: number }>(
        "SELECT body, fetched_ms FROM TTMS_CACHE WHERE cache_key = $1",
        [key],
      );
      return rows[0] ? { body: rows[0].body, fetchedAt: Number(rows[0].fetched_ms) } : null;
    },
    async getMany(keys) {
      const out = new Map<string, { body: string; fetchedAt: number }>();
      if (keys.length === 0) return out;
      for (let i = 0; i < keys.length; i += 100) {
        const chunk = keys.slice(i, i + 100);
        const placeholders = chunk.map((_, n) => `$${n + 1}`).join(", ");
        const rows = await db.query<{ cache_key: string; body: string; fetched_ms: number }>(
          `SELECT cache_key, body, fetched_ms FROM TTMS_CACHE WHERE cache_key IN (${placeholders})`,
          chunk,
        );
        for (const r of rows) out.set(r.cache_key, { body: r.body, fetchedAt: Number(r.fetched_ms) });
      }
      return out;
    },
    async setMany(rows) {
      // One statement per 50 rows keeps the parameter count well below PostgreSQL's limit.
      for (let i = 0; i < rows.length; i += 50) {
        const chunk = rows.slice(i, i + 50);
        const params: unknown[] = [];
        const values = chunk.map((r) => {
          params.push(r.key, r.body, r.fetchedAt);
          return `($${params.length - 2}, $${params.length - 1}, $${params.length})`;
        });
        await db.execute(
          `INSERT INTO TTMS_CACHE (cache_key, body, fetched_ms) VALUES ${values.join(", ")}
           ON CONFLICT (cache_key) DO UPDATE SET body = EXCLUDED.body, fetched_ms = EXCLUDED.fetched_ms`,
          params,
        );
      }
    },
    async set(key, body, fetchedAt) {
      await db.execute(
        `INSERT INTO TTMS_CACHE (cache_key, body, fetched_ms) VALUES ($1, $2, $3)
         ON CONFLICT (cache_key) DO UPDATE SET body = EXCLUDED.body, fetched_ms = EXCLUDED.fetched_ms`,
        [key, body, fetchedAt],
      );
    },
  };
}
