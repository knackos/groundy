import type { SeriesView } from "@/read/market-reader";

/** The part of a series that is sent to the browser. */
export function chartFields(series: SeriesView) {
  const { points, frequency, unit, decimals } = series;
  return { points, frequency, unit, decimals };
}
