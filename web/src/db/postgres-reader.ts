import type { Pool } from "pg";
import type { Frequency } from "@/domain/types";
import type { MarketReader, SeriesView } from "@/read/market-reader";
import { toSeriesView } from "@/read/series-view";
import { DERIVED, type IndicatorKey } from "@/sources/catalogue";
import {
  OBSERVATION_COLUMNS,
  toPoint,
  type ObservationRow,
} from "./series-store";

type SeriesRow = {
  id: string;
  region_key: string;
  region_name: string;
  region_level: string;
  frequency: Frequency;
  unit: string;
  decimals: number;
  flat_threshold: string;
  source_name: string;
  source_url: string;
  attribution: string;
};

/** Reads with the restricted role `groundy_read`. */
export class PostgresReader implements MarketReader {
  constructor(
    private readonly pool: Pool,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async getSeries(
    indicator: IndicatorKey,
    regionKey: string,
  ): Promise<SeriesView | null> {
    const found = await this.pool.query<SeriesRow>(
      `select s.id, r.official_key as region_key, r.name as region_name, r.level as region_level,
         s.frequency, i.unit, i.decimals, i.flat_threshold::text as flat_threshold,
         q.name as source_name, q.url as source_url, q.attribution
       from market.series s
       join market.indicator i on i.id = s.indicator_id
       join market.region r on r.id = s.region_id
       join market.source q on q.id = s.source_id
       where i.key = $1 and r.official_key = $2 and r.valid_to is null and s.variant = ''`,
      [indicator, regionKey],
    );
    const series = found.rows[0];
    if (!series) return null;

    const inputs = DERIVED.find((d) => d.indicator === indicator)?.inputs;
    const [observations, retrievedAt] = await Promise.all([
      this.pool.query<ObservationRow>(
        `select ${OBSERVATION_COLUMNS} from market.latest_observation
         where series_id = $1 order by latest_observation.period`,
        [series.id],
      ),
      this.retrievedAt(inputs ?? [indicator], regionKey),
    ]);
    if (observations.rows.length === 0 || !retrievedAt) return null;

    return toSeriesView(
      {
        indicator,
        region: {
          key: series.region_key,
          name: series.region_name,
          level: series.region_level,
        },
        frequency: series.frequency,
        unit: series.unit,
        decimals: series.decimals,
        flatThreshold: Number(series.flat_threshold),
        points: observations.rows.map(toPoint),
        source: {
          name: series.source_name,
          url: series.source_url,
          attribution: series.attribution,
        },
        retrievedAt: retrievedAt.toISOString(),
      },
      this.now(),
    );
  }

  /**
   * The oldest confirmation among the given sourced series. A series counts as confirmed by a
   * complete run of its source, or by any run that wrote values for it.
   */
  private async retrievedAt(
    indicators: IndicatorKey[],
    regionKey: string,
  ): Promise<Date | null> {
    const { rows } = await this.pool.query<{ retrieved_at: Date | null }>(
      `select min(confirmed.at) as retrieved_at
       from market.series s
       join market.indicator i on i.id = s.indicator_id
       join market.region r on r.id = s.region_id
       cross join lateral (
         select max(coalesce(run.finished_at, run.started_at)) as at
         from market.import_run run
         where run.source_id = s.source_id
           and (run.status = 'succeeded' or run.id in (
             select o.import_run_id from market.observation o where o.series_id = s.id
           ))
       ) confirmed
       where i.key = any($1) and r.official_key = $2 and r.valid_to is null and s.variant = ''`,
      [indicators, regionKey],
    );
    return rows[0]?.retrieved_at ?? null;
  }
}
