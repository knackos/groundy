import type { TileKey } from "@/components/tile-layout";

/** The last part of the address of each detail page: /indicators/<slug>. */
export const SLUGS: Record<TileKey, string> = {
  deposit_rate: "deposit-rate",
  mortgage_rate: "mortgage-rate",
  pfandbrief_yield: "pfandbrief-yield",
  inflation: "inflation",
  house_price_index: "house-price-index",
  gdp_growth: "gdp-growth",
  unemployment_rate: "unemployment-rate",
  inhabitants: "inhabitants",
  median_age: "median-age",
  company_insolvencies: "company-insolvencies",
};
