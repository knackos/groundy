import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { Pool } from "pg";
import { migrate } from "@/db/migrate";
import { CATALOGUE } from "@/sources/catalogue";
import { REGIONAL_CATALOGUE } from "@/sources/regional-catalogue";
import { logNotifier } from "./notifier";
import { runClimate } from "./run-climate";
import { runImport } from "./run-import";
import { runRegions } from "./run-regions";

const USAGE =
  "Usage: cli.ts migrate | cli.ts regions | cli.ts climate | cli.ts import [--source <key>]";

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { source: { type: "string" } },
  });
  const command = positionals[0];
  const only = [...CATALOGUE, ...REGIONAL_CATALOGUE].find(
    (d) => d.source === values.source,
  )?.source;
  if (values.source !== undefined && !only) {
    console.error(`Unknown source "${values.source}"\n${USAGE}`);
    return 2;
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("DATABASE_URL is not set, see .env.example");
    return 2;
  }

  const pool = new Pool({ connectionString });
  try {
    if (command === "migrate") {
      // All commands run in web/, next to the folder db/.
      const versions = await migrate(pool, resolve("../db/migrations"));
      console.log(`applied migrations: ${versions.join(", ") || "none"}`);
      return 0;
    }
    if (command === "regions") {
      const { added, closed } = await runRegions({ pool, fetch });
      console.log(`places added: ${added}, closed: ${closed}`);
      return 0;
    }
    if (command === "climate") {
      const { from, to, loaded } = await runClimate({
        pool,
        fetch,
        now: () => new Date(),
        log: (line) => {
          console.log(line);
        },
      });
      console.log(`climate of ${from} to ${to}, new: ${loaded.length} grids`);
      return 0;
    }
    if (command === "import") {
      const results = await runImport({
        pool,
        fetch,
        now: () => new Date(),
        notifier: logNotifier,
        only,
      });
      console.table(results);
      return results.every((r) => r.status === "succeeded") ? 0 : 1;
    }
    console.error(USAGE);
    return 2;
  } finally {
    await pool.end();
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
