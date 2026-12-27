import type { IndicatorKey } from "@/sources/catalogue";

export const TILES = [
  "deposit_rate",
  "mortgage_rate",
  "pfandbrief_yield",
  "inflation",
  "house_price_index",
  "gdp_growth",
  "unemployment_rate",
  "inhabitants",
  "median_age",
  "company_insolvencies",
] as const satisfies IndicatorKey[];

export type TileKey = (typeof TILES)[number];

/** `order` holds every tile, including the hidden ones. */
export type TileLayout = { order: TileKey[]; hidden: TileKey[] };

export const TILE_STORAGE_KEY = "groundy.tiles.v1";

/** Reads a stored layout. Whatever is unusable in it is replaced by the default. */
export function parseTileLayout(raw: string | null): TileLayout {
  const stored = parseObject(raw);
  const order = knownTiles(stored.order);
  return {
    order: [...order, ...TILES.filter((key) => !order.includes(key))],
    hidden: knownTiles(stored.hidden),
  };
}

export function moveTile(
  layout: TileLayout,
  key: TileKey,
  step: -1 | 1,
): TileLayout {
  const from = layout.order.indexOf(key);
  const neighbour = layout.order[from + step];
  if (from < 0 || !neighbour) return layout;
  const order = layout.order.with(from, neighbour).with(from + step, key);
  return { ...layout, order };
}

export function toggleTile(layout: TileLayout, key: TileKey): TileLayout {
  const hidden = layout.hidden.includes(key)
    ? layout.hidden.filter((other) => other !== key)
    : [...layout.hidden, key];
  return { ...layout, hidden };
}

function parseObject(raw: string | null): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(raw ?? "{}");
    return typeof value === "object" && value !== null ? { ...value } : {};
  } catch {
    return {};
  }
}

function knownTiles(value: unknown): TileKey[] {
  if (!Array.isArray(value)) return [];
  return TILES.filter((key) => value.includes(key)).toSorted(
    (a, b) => value.indexOf(a) - value.indexOf(b),
  );
}
