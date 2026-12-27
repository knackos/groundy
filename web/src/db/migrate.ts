import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Pool } from "pg";

const LOCK_KEY = 4_716_001;
const FILE_NAME = /^V(\d+)__\w+\.sql$/;

/** Applies new `V###__name.sql` files in order, each in its own transaction. Returns their versions. */
export async function migrate(
  pool: Pool,
  directory: string,
): Promise<string[]> {
  const files = (await readdir(directory))
    .flatMap((name) => {
      const version = FILE_NAME.exec(name)?.[1];
      return version === undefined ? [] : [{ name, version }];
    })
    .toSorted((a, b) => Number(a.version) - Number(b.version));

  const client = await pool.connect();
  try {
    await client.query("select pg_advisory_lock($1)", [LOCK_KEY]);
    await client.query(
      `create table if not exists public.schema_version (
         version text primary key,
         name text not null,
         applied_at timestamptz not null default now()
       )`,
    );
    const known = await client.query<{ version: string }>(
      "select version from public.schema_version",
    );
    const applied = new Set(known.rows.map((row) => row.version));

    const added: string[] = [];
    for (const { name, version } of files) {
      if (applied.has(version)) continue;
      await client.query("begin");
      await client.query(await readFile(join(directory, name), "utf8"));
      await client.query(
        "insert into public.schema_version (version, name) values ($1, $2)",
        [version, name],
      );
      await client.query("commit");
      added.push(version);
    }
    return added;
  } finally {
    // Closing the connection also rolls back a failed migration and frees the lock.
    client.release(true);
  }
}
