import {
  placeRows,
  type PlaceLevel,
  type PlaceRow,
} from "@/components/place-levels";
import type { RegionalIndicator } from "@/sources/catalogue";
import { loadSeries } from "./load-series";

/** What is known about a town, in the order of its pages. */
export const PLACE_INDICATORS: RegionalIndicator[] = [
  "unemployment_rate",
  "inhabitants",
  "median_age",
  "gdp_per_capita",
  "company_insolvencies",
];

/** The values of every level a place belongs to. */
export async function loadPlaceRows(
  indicator: RegionalIndicator,
  levels: PlaceLevel[],
): Promise<PlaceRow[]> {
  const keys = levels.flatMap((level) => level.keys);
  const series = new Map(
    await Promise.all(
      keys.map(async (key) => [key, await loadSeries(indicator, key)] as const),
    ),
  );
  return placeRows(levels, series);
}
