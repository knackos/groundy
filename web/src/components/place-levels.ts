import type { SeriesView } from "@/read/market-reader";
import type { Place, RegionLevel } from "@/read/region";

/** One line of the tables for a place. A city can be its own district, or even its own state. */
export type PlaceLevel = {
  label: RegionLevel | "city" | "cityState";
  name: string;
  /** Official keys of the regions it stands for, most local first. */
  keys: string[];
};

export type PlaceRow = { level: PlaceLevel; series: SeriesView | null };

/** The levels a place belongs to, most local first, each area only once. */
export function placeLevels(place: Place): PlaceLevel[] {
  const { municipality, district, state, country } = place;
  const isDistrict = municipality.key === `${district.key}000`;
  const isState = municipality.key === `${state.key}000000`;
  const levels: PlaceLevel[] = [
    {
      label: isState ? "cityState" : isDistrict ? "city" : "municipality",
      name: municipality.name,
      keys: [
        municipality.key,
        ...(isDistrict ? [district.key] : []),
        ...(isState ? [state.key] : []),
      ],
    },
  ];
  if (!isDistrict)
    levels.push({
      label: "district",
      name: district.name,
      keys: [district.key],
    });
  if (!isState)
    levels.push({ label: "state", name: state.name, keys: [state.key] });
  levels.push({ label: "country", name: country.name, keys: [country.key] });
  return levels;
}

/** Never fills a level with the values of another area. */
export function placeRows(
  levels: PlaceLevel[],
  series: Map<string, SeriesView | null>,
): PlaceRow[] {
  return levels.map((level) => ({
    level,
    series:
      level.keys.map((key) => series.get(key)).find((found) => found) ?? null,
  }));
}
