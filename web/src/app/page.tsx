import { useTranslations } from "next-intl";
import { Suspense } from "react";
import {
  AffordabilityPanel,
  chartFields,
} from "@/components/affordability-panel";
import { IndicatorTile, TileHeading } from "@/components/indicator-tile";
import { Loading, Section, Unavailable } from "@/components/section";
import { SeriesChart } from "@/components/series-chart";
import { SourceNote } from "@/components/source-note";
import { TileGrid } from "@/components/tile-grid";
import type { TileKey } from "@/components/tile-layout";
import type { SeriesView } from "@/read/market-reader";
import { SLUGS } from "./kennzahlen/slugs";
import { loadSeries } from "./load-series";

export default function Home() {
  const t = useTranslations();
  return (
    <main>
      <Section title={t("affordability.title")} main>
        <Affordability />
      </Section>
      <Section title={t("pricesAndRates.title")}>
        <PricesAndRates />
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

const tileHref = (indicator: TileKey) => `/kennzahlen/${SLUGS[indicator]}`;

async function Affordability() {
  const series = await loadSeries("affordability_index");
  return series ? <AffordabilityPanel series={series} /> : <Unavailable />;
}

async function PricesAndRates() {
  const [prices, rates] = await Promise.all([
    loadSeries("house_price_index"),
    loadSeries("mortgage_rate"),
  ]);
  return prices && rates ? (
    <PriceAndRateChart prices={prices} rates={rates} />
  ) : (
    <Unavailable />
  );
}

function PriceAndRateChart({
  prices,
  rates,
}: {
  prices: SeriesView;
  rates: SeriesView;
}) {
  const t = useTranslations("pricesAndRates");
  const label = useTranslations("indicators");
  return (
    <>
      <SeriesChart
        name={t("title")}
        series={[
          {
            ...chartFields(prices),
            label: label("house_price_index"),
            axis: "left",
          },
          {
            ...chartFields(rates),
            label: label("mortgage_rate"),
            axis: "right",
            axisName: t("rateAxis"),
          },
        ]}
      />
      <p>{t("note")}</p>
      <SourceNote series={prices} />
      <SourceNote series={rates} />
    </>
  );
}
