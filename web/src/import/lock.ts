import type { Pool, PoolClient } from "pg";

const LOCK_KEY = 4_716_002;

/** Only one import can change the market data at a time, whatever it loads. */
export async function withImportLock<T>(
  pool: Pool,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    const lock = await client.query<{ locked: boolean }>(
      "select pg_try_advisory_lock($1) as locked",
      [LOCK_KEY],
    );
    if (!lock.rows[0]?.locked) throw new Error("an import is already running");
    return await work(client);
  } finally {
    client.release(true); // closing the connection frees the lock
  }
}
