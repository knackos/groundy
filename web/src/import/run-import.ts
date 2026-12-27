import type { Pool, PoolClient } from "pg";
import { ensureSeries, readLatest, writePoints } from "@/db/series-store";
import { inTransaction } from "@/db/transaction";
import type { Point } from "@/domain/types";
import {
  CATALOGUE,
  DERIVED,
  type SeriesDefinition,
  type SourcedIndicator,
  type SourceKey,
} from "@/sources/catalogue";
import {
  REGIONAL_CATALOGUE,
  type RegionalDefinition,
} from "@/sources/regional-catalogue";
import { download } from "./download";
import { withImportLock } from "./lock";
import type { Notifier } from "./notifier";
import { checkPlausible } from "./plausible";
import {
  importRegional,
  type RegionalDependencies,
} from "./run-regional-import";

const REGION = "DE";
const ALERT_AFTER_FAILURES = 3;

export type ImportDependencies = RegionalDependencies & {
  pool: Pool;
  notifier: Notifier;
  catalogue?: SeriesDefinition[];
  regional?: RegionalDefinition[];
  only?: SourceKey;
};

export type SourceResult = {
  source: SourceKey;
  status: "succeeded" | "partial" | "failed";
  rowsWritten: number;
};

/** Fetches, checks and stores all series, then recalculates the derived ones. Safe to repeat. */
export async function runImport(
  deps: ImportDependencies,
): Promise<SourceResult[]> {
  const parts = [
    ...(deps.catalogue ?? CATALOGUE).map(forGermany),
    ...(deps.regional ?? REGIONAL_CATALOGUE).map(forRegions),
  ].filter((part) => !deps.only || part.source === deps.only);
  return withImportLock(deps.pool, async (client) => {
    // Nothing else can be running now, so these runs were killed.
    await client.query(
      `update market.import_run set status = 'failed', finished_at = $1, error = 'aborted'
       where status = 'running'`,
      [deps.now()],
    );

    const results: SourceResult[] = [];
    for (const source of new Set(parts.map((part) => part.source))) {
      const own = parts.filter((part) => part.source === source);
      results.push(await importSource(client, deps, source, own));
    }
    await updateDerived(client, deps);
    return results;
  });
}

/** Something that is imported or fails on its own. `store` returns the number of written rows. */
type Part = {
  source: SourceKey;
  name: string;
  store: (
    client: PoolClient,
    deps: ImportDependencies,
    runId: string,
  ) => Promise<number>;
};

const forRegions = (definition: RegionalDefinition): Part => ({
  source: definition.source,
  name: definition.id,
  store: (client, deps, runId) =>
    importRegional(client, deps, definition, runId),
});

const forGermany = (definition: SeriesDefinition): Part => ({
  source: definition.source,
  name: definition.indicator,
  async store(client, deps, runId) {
    const body = new TextDecoder().decode(await download(definition.url, deps));
    const points = definition.parse(body);
    checkPlausible(points, definition, deps.now());
    return inTransaction(client, async () => {
      const seriesId = await ensureSeries(client, {
        indicator: definition.indicator,
        regionKey: REGION,
        source: definition.source,
        frequency: definition.frequency,
        externalKey: definition.externalKey,
      });
      checkComplete(points, await readLatest(client, seriesId));
      return writePoints(client, seriesId, points, runId, deps.now());
    });
  },
});

async function importSource(
  client: PoolClient,
  deps: ImportDependencies,
  source: SourceKey,
  parts: Part[],
): Promise<SourceResult> {
  const runId = await startRun(client, source, deps.now());
  const errors: string[] = [];
  let rowsWritten = 0;
  for (const part of parts) {
    try {
      rowsWritten += await part.store(client, deps, runId);
    } catch (error) {
      errors.push(`${part.name}: ${messageOf(error)}`);
    }
  }

  const status =
    errors.length === 0
      ? "succeeded"
      : errors.length < parts.length
        ? "partial"
        : "failed";
  const error = errors.join("\n");
  await finishRun(client, runId, deps.now(), status, rowsWritten, error);
  if (status !== "succeeded") await alertIfDue(client, deps, source, error);
  return { source, status, rowsWritten };
}

/** Recalculates each derived series whose inputs are all available. */
async function updateDerived(client: PoolClient, deps: ImportDependencies) {
  const runId = await startRun(client, "groundy", deps.now());
  let rowsWritten = 0;
  try {
    for (const definition of DERIVED) {
      const inputs = new Map<SourcedIndicator, Point[]>();
      for (const indicator of definition.inputs) {
        inputs.set(indicator, await readIndicator(client, indicator));
      }
      const points = definition.compute((key) => inputs.get(key) ?? []);
      if (points.length === 0) continue;
      rowsWritten += await inTransaction(client, async () => {
        const seriesId = await ensureSeries(client, {
          indicator: definition.indicator,
          regionKey: REGION,
          source: "groundy",
          frequency: definition.frequency,
          formulaVersion: definition.formulaVersion,
        });
        return writePoints(client, seriesId, points, runId, deps.now());
      });
    }
  } catch (error) {
    const message = messageOf(error);
    await finishRun(client, runId, deps.now(), "failed", rowsWritten, message);
    throw error;
  }
  await finishRun(client, runId, deps.now(), "succeeded", rowsWritten, "");
}

async function readIndicator(
  client: PoolClient,
  indicator: SourcedIndicator,
): Promise<Point[]> {
  const { rows } = await client.query<{ id: string }>(
    `select s.id from market.series s
     join market.indicator i on i.id = s.indicator_id
     join market.region r on r.id = s.region_id
     where i.key = $1 and r.official_key = $2 and s.kind = 'sourced' and s.variant = ''`,
    [indicator, REGION],
  );
  const id = rows[0]?.id;
  return id === undefined ? [] : readLatest(client, id);
}

function checkComplete(points: Point[], stored: Point[]) {
  const delivered = new Set(points.map((point) => point.period));
  const missing = stored.find((point) => !delivered.has(point.period));
  if (missing) {
    throw new Error(`stored period ${missing.period} is no longer delivered`);
  }
}

async function alertIfDue(
  client: PoolClient,
  { notifier }: ImportDependencies,
  source: SourceKey,
  error: string,
) {
  // One run more than needed, so that only the third failure matches and not later ones.
  const { rows } = await client.query<{ status: string }>(
    `select r.status from market.import_run r
     join market.source s on s.id = r.source_id
     where s.key = $1 order by r.id desc limit $2`,
    [source, ALERT_AFTER_FAILURES + 1],
  );
  const lastSuccess = rows.findIndex((row) => row.status === "succeeded");
  const failures = lastSuccess === -1 ? rows.length : lastSuccess;
  if (failures !== ALERT_AFTER_FAILURES) return;
  try {
    await notifier.sourceFailing(source, failures, error);
  } catch (problem) {
    console.error("could not send the alert:", problem);
  }
}

async function startRun(
  client: PoolClient,
  source: SourceKey | "groundy",
  now: Date,
): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    `insert into market.import_run (source_id, started_at, status)
     select id, $2, 'running' from market.source where key = $1 returning id`,
    [source, now],
  );
  const id = rows[0]?.id;
  if (id === undefined) throw new Error(`unknown source ${source}`);
  return id;
}

async function finishRun(
  client: PoolClient,
  id: string,
  now: Date,
  status: SourceResult["status"],
  rowsWritten: number,
  error: string,
) {
  await client.query(
    `update market.import_run
     set finished_at = $2, status = $3, rows_written = $4, error = nullif($5, '')
     where id = $1`,
    [id, now, status, rowsWritten, error],
  );
}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);
