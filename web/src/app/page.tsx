import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { AffordabilityPanel } from "@/components/affordability-panel";
import { chartFields } from "@/components/chart-fields";
import { COMPARABLE, type ComparableKey } from "@/components/comparison";
import {
  ComparisonChart,
  type Comparable,
} from "@/components/comparison-chart";
import { IndicatorTile, TileHeading } from "@/components/indicator-tile";
import { PlaceSearch } from "@/components/place-search";
import { RangeControl } from "@/components/range-control";
import { Loading, Section, Unavailable } from "@/components/section";
import { SourceNote } from "@/components/source-note";
import { TileGrid } from "@/components/tile-grid";
import type { TileKey } from "@/components/tile-layout";
import { SLUGS } from "./indicators/slugs";
import { loadSeries } from "./load-series";

export default function Home() {
  const t = useTranslations();
  return (
    <main>
      <PlaceSearch />
      <RangeControl />
      <Section title={t("affordability.title")} main>
        <Affordability />
      </Section>
      <Section title={t("comparison.title")}>
        <Comparison />
      </Section>
      <Section title={t("tiles.title")}>
        <TileGrid
          tiles={{
            deposit_rate: tile("deposit_rate"),
            mortgage_rate: tile("mortgage_rate"),
            pfandbrief_yield: tile("pfandbrief_yield"),
            inflation: tile("inflation"),
            house_price_index: tile("house_price_index"),
            gdp_growth: tile("gdp_growth"),
            unemployment_rate: tile("unemployment_rate"),
            inhabitants: tile("inhabitants"),
            median_age: tile("median_age"),
            company_insolvencies: tile("company_insolvencies"),
          }}
        />
      </Section>
    </main>
  );
}

async function Tile({ indicator }: { indicator: TileKey }) {
  return (
    <IndicatorTile
      indicator={indicator}
      href={tileHref(indicator)}
      series={await loadSeries(indicator)}
    />
  );
}

function tile(indicator: TileKey) {
  return (
    <Suspense
      fallback={
        <>
          <TileHeading indicator={indicator} href={tileHref(indicator)} />
          <Loading />
        </>
      }
    >
      <Tile indicator={indicator} />
    </Suspense>
  );
}

const tileHref = (indicator: TileKey) => `/indicators/${SLUGS[indicator]}`;

async function Affordability() {
  const series = await loadSeries("affordability_index");
  return series ? <AffordabilityPanel series={series} /> : <Unavailable />;
}

async function Comparison() {
  const entries = await Promise.all(
    COMPARABLE.map(async (key) => [key, await loadSeries(key)] as const),
  );
  if (entries.every(([, series]) => !series)) return <Unavailable />;
  const indicators = Object.fromEntries(
    entries.map(([key, series]): [ComparableKey, Comparable] => [
      key,
      {
        series: series && chartFields(series),
        source: series && <SourceNote series={series} />,
      },
    ]),
  ) as Record<ComparableKey, Comparable>;
  return <ComparisonChart indicators={indicators} />;
}
