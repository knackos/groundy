import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AffordabilityPanel } from "@/components/affordability-panel";
import { chartFields } from "@/components/chart-fields";
import { COMPARABLE, type ComparableKey } from "@/components/comparison";
import {
  ComparisonChart,
  type Comparable,
} from "@/components/comparison-chart";
import { IndicatorTile, TileHeading } from "@/components/indicator-tile";
import { RangeControl } from "@/components/range-control";
import { Loading, Section, Unavailable } from "@/components/section";
import { SourceNote } from "@/components/source-note";
import { TileGrid } from "@/components/tile-grid";
import type { TileKey } from "@/components/tile-layout";
import { SLUGS } from "../indicators/slugs";
import { loadSeries } from "../load-series";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("market.title")} – ${t("app.title")}` };
}

/** Everything about the market in Germany as curves and tiles. */
export default function MarketPage() {
  const t = useTranslations();
  return (
    <main>
      <p>
        <Link href="/">{t("overview.back")}</Link>
      </p>
      <h1>{t("market.title")}</h1>
      <RangeControl />
      <Section title={t("affordability.title")}>
        <Affordability />
      </Section>
      <Section title={t("comparison.title")}>
        <Comparison />
      </Section>
      <Section id="figures" title={t("tiles.title")}>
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
