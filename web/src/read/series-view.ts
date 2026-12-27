import { classify } from "@/domain/classify";
import type { Frequency, Point } from "@/domain/types";
import { CATALOGUE, DERIVED, type IndicatorKey } from "@/sources/catalogue";
import { REGIONAL_CATALOGUE } from "@/sources/regional-catalogue";
import type { SeriesView } from "./market-reader";
import type { RegionLevel } from "./region";

const DAY_MS = 24 * 60 * 60 * 1000;

/** What a reader has to look up; the rest of the view follows from it and the catalogue. */
export type SeriesRecord = {
  indicator: IndicatorKey;
  region: SeriesView["region"];
  frequency: Frequency;
  unit: string;
  decimals: number;
  flatThreshold: number;
  points: Point[];
  source: SeriesView["source"];
  retrievedAt: string;
};

export function toSeriesView(record: SeriesRecord, now: Date): SeriesView {
  const { flatThreshold, source, ...rest } = record;
  const regional = regionalDefinition(record.indicator, record.region.level);
  const definition =
    regional ??
    [...CATALOGUE, ...DERIVED].find(
      (candidate) => candidate.indicator === record.indicator,
    );
  if (!definition)
    throw new Error(`${record.indicator} is not in the catalogue`);

  const latest = record.points.at(-1)?.period ?? "1970-01-01";
  const ageInDays = (now.getTime() - Date.parse(latest)) / DAY_MS;
  return {
    ...rest,
    source: {
      ...source,
      attribution: definition.attribution ?? source.attribution,
    },
    stale: ageInDays > definition.staleAfterDays,
    classification: regional?.unclassified
      ? null
      : classify(record.points, record.frequency, flatThreshold),
  };
}

/** Where the values of an indicator come from at a level, if it exists for several regions. */
export const regionalDefinition = (
  indicator: IndicatorKey,
  level: RegionLevel,
) =>
  REGIONAL_CATALOGUE.find(
    (definition) =>
      definition.indicator === indicator && definition.levels.includes(level),
  );
