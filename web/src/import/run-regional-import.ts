import type { PoolClient } from "pg";
import { writeRegionalPoints } from "@/db/regional-store";
import { addMonths } from "@/domain/period";
import type { RegionPoints } from "@/sources/format";
import type { RegionalDefinition } from "@/sources/regional-catalogue";
import { download, type DownloadDependencies } from "./download";
import { checkPlausible } from "./plausible";

/** A few regions can be too new or too old for the stored register. More mean a wrong file. */
const MAX_UNKNOWN_SHARE = 0.02;
const MIN_TOLERATED_UNKNOWN = 2;
/** Regions that already have values are expected again. Countries and states never go missing. */
const MAX_MISSING_SHARE = 0.02;
/** After so many regions in a row without a newer value, the source has not published it yet. */
const MAX_WITHOUT_NEWS = 3;

export type RegionalDependencies = DownloadDependencies & {
  now: () => Date;
  /** Between two requests to the interface for current values. */
  pauseMs?: number;
  maxFailuresInARow?: number;
};

/** Fetches, checks and stores one regional definition. Returns the number of written rows. */
export async function importRegional(
  client: PoolClient,
  deps: RegionalDependencies,
  definition: RegionalDefinition,
  importRunId: string,
): Promise<number> {
  const bodies = await Promise.all(
    definition.urls.map((url) => download(url, deps)),
  );
  const series = await toKnownRegions(
    client,
    definition,
    definition.parse(bodies),
  );
  await checkRegions(client, definition, series);
  for (const { points } of series) {
    checkPlausible(points, definition, deps.now());
  }
  const written = await writeRegionalPoints(client, definition, series, {
    complete: true,
    importRunId,
    recordedAt: deps.now(),
  });
  if (!definition.current) return written;
  return (
    written +
    (await importCurrent(client, deps, definition, series, importRunId))
  );
}

/** Replaces the codes of the source by official keys and leaves out unknown regions. */
async function toKnownRegions(
  client: PoolClient,
  definition: RegionalDefinition,
  series: RegionPoints[],
): Promise<RegionPoints[]> {
  const { rows } = await client.query<{ key: string; code: string }>(
    `select official_key as key, ${definition.regionCode === "nuts" ? "nuts_code" : "official_key"} as code
     from market.region where valid_to is null`,
  );
  const keys = new Map(rows.map(({ key, code }) => [code, key]));
  if (keys.size <= 1) {
    throw new Error("no places are stored, run market:regions first");
  }

  const unknown = series.filter(({ region }) => !keys.has(region));
  const tolerated = Math.max(
    MIN_TOLERATED_UNKNOWN,
    series.length * MAX_UNKNOWN_SHARE,
  );
  const names = unknown
    .slice(0, 10)
    .map(({ region }) => region)
    .join(", ");
  if (unknown.length > tolerated) {
    throw new Error(
      `${unknown.length} of ${series.length} regions are unknown: ${names}`,
    );
  }
  if (unknown.length > 0) {
    console.warn(`${definition.id}: left out unknown regions ${names}`);
  }
  return series.flatMap((one) => {
    const key = keys.get(one.region);
    return key === undefined ? [] : [{ ...one, region: key }];
  });
}

/** Rejects a delivery that lacks regions it had before. Merged places are closed, so not expected. */
async function checkRegions(
  client: PoolClient,
  { indicator, source, levels }: RegionalDefinition,
  series: RegionPoints[],
) {
  const { rows } = await client.query<{ key: string; large: boolean }>(
    `select r.official_key as key, r.level in ('country', 'state') as large
     from market.region r
     where r.valid_to is null and r.level = any($3) and exists (
       select 1 from market.series s
       join market.indicator i on i.id = s.indicator_id
       join market.source q on q.id = s.source_id
       join market.observation o on o.series_id = s.id
       where s.region_id = r.id and i.key = $1 and q.key = $2
     )
     order by 1`,
    [indicator, source, levels],
  );
  const delivered = new Set(series.map(({ region }) => region));
  const missing = rows.filter(({ key }) => !delivered.has(key));
  if (
    missing.some(({ large }) => large) ||
    missing.length > rows.length * MAX_MISSING_SHARE
  ) {
    const names = missing.slice(0, 10).map(({ key }) => key);
    throw new Error(
      `${missing.length} of ${rows.length} regions are no longer delivered: ${names.join(", ")}`,
    );
  }
}

/** Asks for the latest values of each region that has none for the previous month yet. */
async function importCurrent(
  client: PoolClient,
  deps: RegionalDependencies,
  definition: RegionalDefinition,
  series: RegionPoints[],
  importRunId: string,
): Promise<number> {
  const { current } = definition;
  if (!current) return 0;
  const { pauseMs = 200, maxFailuresInARow = 20 } = deps;
  const latest = await latestPeriods(client, definition);
  const previousMonth = addMonths(deps.now().toISOString().slice(0, 10), -1);

  const found: RegionPoints[] = [];
  let failures = 0;
  let withoutNews = 0;
  let problem = "";
  for (const { region, name, points: delivered } of series) {
    const known = latest.get(region) ?? "";
    if (known >= previousMonth || !name) continue;
    if (failures === maxFailuresInARow || withoutNews === MAX_WITHOUT_NEWS) {
      break;
    }
    try {
      const points = current.parse(await download(current.url(name), deps));
      checkPlausible(points, definition, deps.now());
      failures = 0;
      withoutNews = (points.at(-1)?.period ?? "") > known ? 0 : withoutNews + 1;
      // The file is the authority for the months it contains.
      const end = delivered.at(-1)?.period ?? "";
      found.push({
        region,
        points: points.filter((point) => point.period > end),
      });
    } catch (error) {
      failures++;
      problem = error instanceof Error ? error.message : String(error);
      console.warn(
        `${definition.id}: no current value for ${name}: ${problem}`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, pauseMs));
  }

  const written = await writeRegionalPoints(client, definition, found, {
    complete: false,
    importRunId,
    recordedAt: deps.now(),
  });
  if (failures === maxFailuresInARow) {
    throw new Error(`the interface for current values fails: ${problem}`);
  }
  return written;
}

async function latestPeriods(
  client: PoolClient,
  { indicator, source }: RegionalDefinition,
): Promise<Map<string, string>> {
  const { rows } = await client.query<{ key: string; period: string }>(
    `select r.official_key as key, max(o.period)::text as period
     from market.observation o
     join market.series s on s.id = o.series_id
     join market.indicator i on i.id = s.indicator_id
     join market.source q on q.id = s.source_id
     join market.region r on r.id = s.region_id
     where i.key = $1 and q.key = $2 and r.valid_to is null
     group by 1`,
    [indicator, source],
  );
  return new Map(rows.map(({ key, period }) => [key, period]));
}
