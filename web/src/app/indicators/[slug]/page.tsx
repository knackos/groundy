import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { chartFields } from "@/components/chart-fields";
import { IndicatorNote } from "@/components/indicator-note";
import { LatestValue } from "@/components/indicator-tile";
import { lineSeries } from "@/components/line-series";
import { RangeControl } from "@/components/range-control";
import { Section, Unavailable } from "@/components/section";
import { SeriesChart } from "@/components/series-chart";
import { SeriesReading } from "@/components/series-line";
import { SourceNote } from "@/components/source-note";
import { TILES, type TileKey } from "@/components/tile-layout";
import type { SeriesView } from "@/read/market-reader";
import { loadSeries } from "../../load-series";
import { SLUGS } from "../slugs";

type Props = PageProps<"/indicators/[slug]">;

async function indicatorOf({ params }: Props): Promise<TileKey> {
  const { slug } = await params;
  return TILES.find((key) => SLUGS[key] === slug) ?? notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const indicator = await indicatorOf(props);
  const t = await getTranslations();
  return { title: `${t(`indicators.${indicator}`)} – ${t("app.title")}` };
}

export default async function IndicatorPage(props: Props) {
  const indicator = await indicatorOf(props);
  const t = await getTranslations("indicators");
  return (
    <main>
      <RangeControl />
      <Section title={t(indicator)} main>
        <Indicator indicator={indicator} />
      </Section>
    </main>
  );
}

async function Indicator({ indicator }: { indicator: TileKey }) {
  const series = await loadSeries(indicator);
  return series ? (
    <IndicatorDetails indicator={indicator} series={series} />
  ) : (
    <Unavailable />
  );
}

function IndicatorDetails({
  indicator,
  series,
}: {
  indicator: TileKey;
  series: SeriesView;
}) {
  const label = useTranslations("indicators")(indicator);
  return (
    <>
      <LatestValue series={series} />
      <SeriesReading series={lineSeries(series)} />
      <IndicatorNote indicator={indicator} />
      <SeriesChart
        name={label}
        series={[{ ...chartFields(series), label, axis: "left" }]}
      />
      <SourceNote series={series} />
    </>
  );
}
