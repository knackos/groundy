import type { Pool, PoolClient } from "pg";
import { ensureSeries, readLatest, writePoints } from "@/db/series-store";
import type { Point } from "@/domain/types";
import {
  CATALOGUE,
  DERIVED,
  type SeriesDefinition,
  type SourcedIndicator,
  type SourceKey,
} from "@/sources/catalogue";
import type { Notifier } from "./notifier";

const REGION = "DE";
const LOCK_KEY = 4_716_002;
const TIMEOUT_MS = 30_000;
const MAX_ATTEMPTS = 3;
const ALERT_AFTER_FAILURES = 3;

export type ImportDependencies = {
  pool: Pool;
  fetch: typeof fetch;
  now: () => Date;
  notifier: Notifier;
  catalogue?: SeriesDefinition[];
  retryDelayMs?: number;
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
  const catalogue = (deps.catalogue ?? CATALOGUE).filter(
    (definition) => !deps.only || definition.source === deps.only,
  );
  const client = await deps.pool.connect();
  try {
    const lock = await client.query<{ locked: boolean }>(
      "select pg_try_advisory_lock($1) as locked",
      [LOCK_KEY],
    );
    if (!lock.rows[0]?.locked) throw new Error("an import is already running");

    // Nothing else can be running now, so these runs were killed.
    await client.query(
      `update market.import_run set status = 'failed', finished_at = $1, error = 'aborted'
       where status = 'running'`,
      [deps.now()],
    );

    const results: SourceResult[] = [];
    for (const source of new Set(catalogue.map((d) => d.source))) {
      const definitions = catalogue.filter((d) => d.source === source);
      results.push(await importSource(client, deps, source, definitions));
    }
    await updateDerived(client, deps);
    return results;
  } finally {
    client.release(true); // closing the connection frees the lock
  }
}

async function importSource(
  client: PoolClient,
  deps: ImportDependencies,
  source: SourceKey,
  definitions: SeriesDefinition[],
): Promise<SourceResult> {
  const runId = await startRun(client, source, deps.now());
  const errors: string[] = [];
  let rowsWritten = 0;
  for (const definition of definitions) {
    try {
      const body = await download(definition.url, deps);
      const points = definition.parse(body);
      checkPlausible(points, definition, deps.now());
      rowsWritten += await inTransaction(client, async () => {
        const seriesId = await ensureSeries(client, {
          indicator: definition.indicator,
          regionKey: REGION,
          source,
          frequency: definition.frequency,
          externalKey: definition.externalKey,
        });
        checkComplete(points, await readLatest(client, seriesId));
        return writePoints(client, seriesId, points, runId, deps.now());
      });
    } catch (error) {
      errors.push(`${definition.indicator}: ${messageOf(error)}`);
    }
  }

  const status =
    errors.length === 0
      ? "succeeded"
      : errors.length < definitions.length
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

function checkPlausible(
  points: Point[],
  { min, max }: SeriesDefinition,
  now: Date,
) {
  const today = now.toISOString().slice(0, 10);
  for (const { period, value } of points) {
    if (value < min || value > max) {
      throw new Error(`implausible value ${value} for ${period}`);
    }
    if (period > today) throw new Error(`period ${period} is in the future`);
  }
}

function checkComplete(points: Point[], stored: Point[]) {
  const delivered = new Set(points.map((point) => point.period));
  const missing = stored.find((point) => !delivered.has(point.period));
  if (missing) {
    throw new Error(`stored period ${missing.period} is no longer delivered`);
  }
}

async function download(
  url: string,
  { fetch, retryDelayMs = 1000 }: ImportDependencies,
): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    const problem = await attemptDownload(url, fetch);
    if ("body" in problem) return problem.body;
    if (!problem.retry || attempt === MAX_ATTEMPTS) throw problem.error;
    const delay = retryDelayMs * 2 ** (attempt - 1);
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}

async function attemptDownload(
  url: string,
  fetch: ImportDependencies["fetch"],
): Promise<{ body: string } | { error: Error; retry: boolean }> {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return { body: await response.text() };
    return {
      error: new Error(`HTTP status ${response.status}`),
      retry: response.status === 429 || response.status >= 500,
    };
  } catch (error) {
    // Unreachable, timed out or cut off while reading.
    return { error: new Error(messageOf(error)), retry: true };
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

async function inTransaction<T>(
  client: PoolClient,
  work: () => Promise<T>,
): Promise<T> {
  await client.query("begin");
  try {
    const result = await work();
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);
