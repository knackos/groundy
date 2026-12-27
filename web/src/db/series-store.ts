import type { PoolClient } from "pg";
import type { Frequency, Point } from "@/domain/types";
import type { IndicatorKey, SourceKey } from "@/sources/catalogue";

export type SeriesRef = {
  indicator: IndicatorKey;
  regionKey: string;
  source: SourceKey | "groundy";
  frequency: Frequency;
  variant?: string;
  externalKey?: string;
  /** Set for calculated series only. */
  formulaVersion?: number;
};

/** Finds or creates the series and returns its id. */
export async function ensureSeries(
  client: PoolClient,
  ref: SeriesRef,
): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    `insert into market.series
       (indicator_id, region_id, source_id, frequency, variant, external_key, kind, formula_version)
     select i.id, r.id, s.id, $4, $5, $6, $7, $8
     from market.indicator i, market.region r, market.source s
     where i.key = $1 and r.official_key = $2 and r.valid_to is null and s.key = $3
     on conflict (indicator_id, region_id, source_id, frequency, variant)
     do update set external_key = excluded.external_key, formula_version = excluded.formula_version
     returning id`,
    [
      ref.indicator,
      ref.regionKey,
      ref.source,
      ref.frequency,
      ref.variant ?? "",
      ref.externalKey ?? null,
      ref.formulaVersion === undefined ? "sourced" : "derived",
      ref.formulaVersion ?? null,
    ],
  );
  const id = rows[0]?.id;
  if (id === undefined) {
    throw new Error(
      `unknown indicator, region or source: ${ref.indicator}, ${ref.regionKey}, ${ref.source}`,
    );
  }
  return id;
}

export type ObservationRow = { period: string; value: string; status: string };

/** Columns to select for `toPoint`: as text, so that no time zone or rounding interferes. */
export const OBSERVATION_COLUMNS =
  "period::text as period, value::text as value, status";

export const toPoint = (row: ObservationRow): Point => ({
  period: row.period,
  value: Number(row.value),
  provisional: row.status === "provisional",
});

export async function readLatest(
  client: PoolClient,
  seriesId: string,
): Promise<Point[]> {
  const { rows } = await client.query<ObservationRow>(
    `select ${OBSERVATION_COLUMNS} from market.latest_observation
     where series_id = $1 order by latest_observation.period`,
    [seriesId],
  );
  return rows.map(toPoint);
}

/** Adds a row for every point that is new or differs from the latest one. Returns their number. */
export async function writePoints(
  client: PoolClient,
  seriesId: string,
  points: Point[],
  importRunId: string,
  recordedAt: Date,
): Promise<number> {
  const stored = new Map(
    (await readLatest(client, seriesId)).map((point) => [point.period, point]),
  );
  const changed = points.filter((point) => {
    const known = stored.get(point.period);
    return (
      known?.value !== point.value || known.provisional !== point.provisional
    );
  });
  if (changed.length === 0) return 0;

  await client.query(
    `insert into market.observation (series_id, period, value, status, recorded_at, import_run_id)
     select $1, period, value, status, $5, $6
     from unnest($2::date[], $3::numeric[], $4::text[]) as new (period, value, status)`,
    [
      seriesId,
      changed.map((point) => point.period),
      changed.map((point) => String(point.value)),
      changed.map((point) => (point.provisional ? "provisional" : "final")),
      recordedAt,
      importRunId,
    ],
  );
  return changed.length;
}
