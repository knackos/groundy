import type { PoolClient } from "pg";
import type { Frequency } from "@/domain/types";
import type { IndicatorKey, SourceKey } from "@/sources/catalogue";
import type { RegionPoints } from "@/sources/format";
import { inTransaction } from "./transaction";

export type RegionalRef = {
  indicator: IndicatorKey;
  source: SourceKey;
  frequency: Frequency;
};

/**
 * Stores the values of many regions, given by their official keys, with a few statements instead
 * of one per region. Only new and changed values add rows. Returns their number.
 *
 * With `complete`, `series` holds the whole history up to its last period, and a stored period
 * that is missing in it rejects everything.
 */
export async function writeRegionalPoints(
  client: PoolClient,
  ref: RegionalRef,
  series: RegionPoints[],
  {
    complete,
    importRunId,
    recordedAt,
  }: { complete: boolean; importRunId: string; recordedAt: Date },
): Promise<number> {
  const rows = series.flatMap(({ region, points }) =>
    points.map((point) => ({ region, ...point })),
  );
  return inTransaction(client, async () => {
    await client.query(
      `insert into market.series (indicator_id, region_id, source_id, frequency, kind)
       select i.id, r.id, s.id, $3, 'sourced'
       from market.indicator i, market.source s, market.region r
       where i.key = $1 and s.key = $2 and r.official_key = any($4) and r.valid_to is null
       on conflict (indicator_id, region_id, source_id, frequency, variant) do nothing`,
      [
        ref.indicator,
        ref.source,
        ref.frequency,
        series.map(({ region }) => region),
      ],
    );
    await client.query(
      `create temporary table incoming on commit drop as
       select s.id as series_id, new.region, new.period, new.value, new.status
       from unnest($4::text[], $5::date[], $6::numeric[], $7::text[])
         as new (region, period, value, status)
       join market.region r on r.official_key = new.region and r.valid_to is null
       join market.series s on s.region_id = r.id and s.frequency = $3 and s.variant = ''
       join market.indicator i on i.id = s.indicator_id and i.key = $1
       join market.source q on q.id = s.source_id and q.key = $2`,
      [
        ref.indicator,
        ref.source,
        ref.frequency,
        rows.map((row) => row.region),
        rows.map((row) => row.period),
        rows.map((row) => String(row.value)),
        rows.map((row) => (row.provisional ? "provisional" : "final")),
      ],
    );
    await client.query("analyze incoming");
    if (complete) await checkComplete(client);

    const { rowCount } = await client.query(
      `insert into market.observation
         (series_id, period, value, status, recorded_at, import_run_id)
       select new.series_id, new.period, new.value, new.status, $1, $2
       from incoming new
       left join lateral (
         select o.value, o.status from market.observation o
         where o.series_id = new.series_id and o.period = new.period
         order by o.recorded_at desc limit 1
       ) known on true
       where (known.value, known.status) is distinct from (new.value, new.status)`,
      [recordedAt, importRunId],
    );
    return rowCount ?? 0;
  });
}

async function checkComplete(client: PoolClient) {
  const { rows } = await client.query<{ region: string; period: string }>(
    `select last.region, o.period::text as period
     from (select series_id, region, max(period) as period from incoming group by 1, 2) last
     join market.observation o on o.series_id = last.series_id and o.period <= last.period
     where not exists (
       select 1 from incoming i where i.series_id = o.series_id and i.period = o.period
     )
     order by 1, 2 limit 1`,
  );
  const missing = rows[0];
  if (missing) {
    throw new Error(
      `stored period ${missing.period} of region ${missing.region} is no longer delivered`,
    );
  }
}
