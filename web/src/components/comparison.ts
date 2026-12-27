import type { TileKey } from "./tile-layout";

/** The indicators that can be compared. The position decides the colour, so only append. */
export const COMPARABLE = [
  "house_price_index",
  "mortgage_rate",
  "deposit_rate",
  "pfandbrief_yield",
  "inflation",
  "gdp_growth",
] as const satisfies TileKey[];

export type ComparableKey = (typeof COMPARABLE)[number];

const DEFAULT: ComparableKey[] = ["house_price_index", "mortgage_rate"];

export const COMPARISON_STORE = "groundy.comparison.v1";

/** Reads a stored selection; the default if it is unusable. */
export function parseComparison(raw: string | null): ComparableKey[] {
  try {
    const stored: unknown = JSON.parse(raw ?? "null");
    if (!Array.isArray(stored)) return DEFAULT;
    return COMPARABLE.filter((key) => stored.includes(key));
  } catch {
    return DEFAULT;
  }
}

export function toggleComparison(
  selected: ComparableKey[],
  key: ComparableKey,
): ComparableKey[] {
  return COMPARABLE.filter(
    (other) => selected.includes(other) !== (other === key),
  );
}

/** Percentages share the right axis when an index needs the left one. */
export function assignAxes(series: { unit: string }[]): ("left" | "right")[] {
  const mixed = series.some(({ unit }) => unit !== "percent");
  return series.map(({ unit }) =>
    mixed && unit === "percent" ? "right" : "left",
  );
}
