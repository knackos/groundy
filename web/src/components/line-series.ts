import type { SeriesView } from "@/read/market-reader";

export type LineSeries = Pick<
  SeriesView,
  | "indicator"
  | "points"
  | "frequency"
  | "unit"
  | "decimals"
  | "flatThreshold"
  | "stale"
>;

/** The part of a series that is sent to the browser to read and judge it. */
export function lineSeries({
  indicator,
  points,
  frequency,
  unit,
  decimals,
  flatThreshold,
  stale,
}: SeriesView): LineSeries {
  return {
    indicator,
    points,
    frequency,
    unit,
    decimals,
    flatThreshold,
    stale,
  };
}
