import type { Classification } from "@/domain/classify";
import type { Frequency, Point } from "@/domain/types";
import type { IndicatorKey } from "@/sources/catalogue";
import type { Place, PlaceHits, RegionView } from "./region";

export type SeriesView = {
  indicator: IndicatorKey;
  region: RegionView;
  frequency: Frequency;
  unit: string;
  decimals: number;
  /** A change below this counts as none. */
  flatThreshold: number;
  points: Point[];
  source: { name: string; url: string; attribution: string };
  /** When the values were last confirmed by the source, as ISO 8601 in UTC. */
  retrievedAt: string;
  stale: boolean;
  classification: Classification | null;
};

/** The only way for the user interface to get market data. A separate backend can implement it later. */
export interface MarketReader {
  /** `null` if there is no such series or it has no values yet. */
  getSeries(
    indicator: IndicatorKey,
    regionKey: string,
  ): Promise<SeriesView | null>;
  /** The municipality with this official key, or `null`. */
  getPlace(key: string): Promise<Place | null>;
  /** Municipalities by name, postcode or state; exact names first, then by size. */
  searchPlaces(query: string): Promise<PlaceHits>;
}
