import { cache } from "react";
import { getMarketReader, type SeriesView } from "@/read";
import type { IndicatorKey } from "@/sources/catalogue";

/** A series for Germany, or `null` when it cannot be shown. A failure affects only its own section.
 * Read once per request, although tiles and comparison both need it. */
export const loadSeries = cache(async function loadSeries(
  indicator: IndicatorKey,
): Promise<SeriesView | null> {
  try {
    return await getMarketReader().getSeries(indicator, "DE");
  } catch (error) {
    console.error(`could not read ${indicator}:`, error);
    return null;
  }
});
