import type { TileKey } from "@/components/tile-layout";

export const SLUGS: Record<TileKey, string> = {
  deposit_rate: "leitzins",
  mortgage_rate: "bauzins",
  pfandbrief_yield: "pfandbriefrendite",
  inflation: "inflation",
  house_price_index: "preisindex",
  gdp_growth: "bip",
};
