import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Pool, PoolClient } from "pg";
import { publishClimate, saveYear, storedYears } from "@/db/climate-store";
import type { Grid } from "@/domain/grid";
import {
  CLIMATE_KEYS,
  CLIMATE_LIMITS,
  gridUrl,
  parseClimateGrid,
  type ClimateKey,
  type ClimateLimits,
} from "@/sources/dwd-grid";
import {
  readWindMonth,
  windUrl,
  yearOfWind,
  type WindMonth,
} from "@/sources/dwd-wind";
import { download, HttpError } from "./download";
import { withImportLock } from "./lock";

/** Single years swing widely, above all precipitation. */
const YEARS = 10;
/** A month of wind has 200 MB. */
const TIMEOUT_MS = 120_000;
const DOWNLOADS_AT_ONCE = 2;
/** December comes first, because it is the last one to be published. */
const MONTHS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

type Dependencies = {
  pool: Pool;
  fetch: typeof fetch;
  now: () => Date;
  retryDelayMs?: number;
  limits?: ClimateLimits;
  log?: (line: string) => void;
};

/**
 * Loads sun, precipitation and wind of the last ten years that are complete for all three. Every
 * year is stored as soon as it is there, so an interrupted run goes on where it stopped.
 */
export async function runClimate(
  deps: Dependencies,
): Promise<{ from: number; to: number; loaded: string[] }> {
  return withImportLock(deps.pool, async (client) => {
    const loaded: string[] = [];
    let to = deps.now().getUTCFullYear() - 1;
    try {
      loaded.push(...(await loadYear(client, to, deps)));
    } catch (error) {
      if (!isUnpublished(error)) throw error;
      to--;
    }
    const from = to - YEARS + 1;
    for (let year = to; year >= from; year--) {
      loaded.push(...(await loadYear(client, year, deps)));
    }
    await publishClimate(client, { from, to });
    return { from, to, loaded };
  });
}

const isUnpublished = (error: unknown) =>
  error instanceof Error &&
  error.cause instanceof HttpError &&
  error.cause.status === 404;

/** Stores what is not there yet and says what that was. */
async function loadYear(
  client: PoolClient,
  year: number,
  deps: Dependencies,
): Promise<string[]> {
  const loaded: string[] = [];
  for (const key of CLIMATE_KEYS) {
    if ((await storedYears(client, key)).includes(year)) continue;
    const name = `${key} ${year}`;
    let grid: Grid;
    try {
      grid = await fetchYear(key, year, deps);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`${name}: ${reason}`, { cause: error });
    }
    await saveYear(client, key, year, grid);
    deps.log?.(`loaded ${name}`);
    loaded.push(name);
  }
  return loaded;
}

async function fetchYear(
  key: ClimateKey,
  year: number,
  deps: Dependencies,
): Promise<Grid> {
  const { limits = CLIMATE_LIMITS } = deps;
  if (key === "wind") {
    return yearOfWind(await fetchWind(year, deps), limits.wind);
  }
  const body = await download(gridUrl(key, year), {
    ...deps,
    timeoutMs: TIMEOUT_MS,
  });
  return parseClimateGrid(body, key, limits[key]);
}

async function fetchWind(
  year: number,
  deps: Dependencies,
): Promise<WindMonth[]> {
  const { limits = CLIMATE_LIMITS } = deps;
  const folder = await mkdtemp(join(tmpdir(), "groundy-wind-"));
  const waiting = [...MONTHS];
  const months: WindMonth[] = [];

  async function work() {
    for (let month = waiting.shift(); month; month = waiting.shift()) {
      const path = join(folder, `${month}.nc`);
      try {
        const body = await download(windUrl(year, month), {
          ...deps,
          timeoutMs: TIMEOUT_MS,
        });
        await writeFile(path, body);
        months.push(await readWindMonth(path, year, month, limits.wind));
        await rm(path);
      } catch (error) {
        waiting.length = 0; // the year is lost, so the other downloads are of no use
        throw error;
      }
    }
  }

  try {
    const results = await Promise.allSettled(
      Array.from({ length: DOWNLOADS_AT_ONCE }, work),
    );
    const failed = results.find((result) => result.status === "rejected");
    if (failed) throw failed.reason;
    return months;
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
