import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { chartFields } from "@/components/chart-fields";
import { connectedParts } from "@/components/chart-options";
import { IndicatorNote } from "@/components/indicator-note";
import {
  placeLevels,
  placeRows,
  type PlaceLevel,
  type PlaceRow,
} from "@/components/place-levels";
import { PlaceSearch } from "@/components/place-search";
import { PlaceTable } from "@/components/place-table";
import { RangeControl } from "@/components/range-control";
import { Section, Unavailable } from "@/components/section";
import { SeriesChart } from "@/components/series-chart";
import { SourceNote } from "@/components/source-note";
import type { SeriesView } from "@/read";
import type { RegionalIndicator } from "@/sources/catalogue";
import { loadPlace } from "../../../load-place";
import { loadSeries } from "../../../load-series";
import { placeHref } from "../../href";

type Props = PageProps<"/places/[key]/figures">;

const INDICATORS: RegionalIndicator[] = [
  "unemployment_rate",
  "inhabitants",
  "median_age",
  "gdp_per_capita",
  "company_insolvencies",
];

async function placeOf({ params }: Props) {
  const place = await loadPlace((await params).key);
  return place === null ? notFound() : place;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const place = await placeOf(props);
  const app = (await getTranslations("app"))("title");
  return { title: place ? `${place.municipality.name} – ${app}` : app };
}

/** Every figure of a town, next to those of its district, state and country. */
export default async function PlaceFiguresPage(props: Props) {
  const place = await placeOf(props);
  const t = await getTranslations();
  if (!place)
    return (
      <main>
        <PlaceSearch />
        <Unavailable />
      </main>
    );
  const levels = placeLevels(place);
  return (
    <main>
      <PlaceSearch />
      <p>
        <Link href={placeHref(place.municipality.key)}>
          {t("overview.back")}
        </Link>
      </p>
      <h1>{place.municipality.name}</h1>
      <RangeControl />
      {INDICATORS.map((indicator) => (
        <Section key={indicator} title={t(`indicators.${indicator}`)}>
          <Figures indicator={indicator} levels={levels} />
        </Section>
      ))}
    </main>
  );
}

async function Figures({
  indicator,
  levels,
}: {
  indicator: RegionalIndicator;
  levels: PlaceLevel[];
}) {
  const keys = levels.flatMap((level) => level.keys);
  const series = new Map(
    await Promise.all(
      keys.map(async (key) => [key, await loadSeries(indicator, key)] as const),
    ),
  );
  return (
    <FigureDetails indicator={indicator} rows={placeRows(levels, series)} />
  );
}

function FigureDetails({
  indicator,
  rows,
}: {
  indicator: RegionalIndicator;
  rows: PlaceRow[];
}) {
  const t = useTranslations();
  const place = rows[0];
  const charted = rows.find((row) => row.series);
  if (!place || !charted?.series) return <Unavailable />;
  const { level, series } = charted;
  const region = `${level.name} (${t(`place.levels.${level.label}`)})`;
  return (
    <>
      <PlaceTable rows={rows} />
      <IndicatorNote indicator={indicator} />
      {charted !== place && (
        <p>{t("place.other", { place: place.level.name, region })}</p>
      )}
      <SeriesChart
        name={`${t(`indicators.${indicator}`)}, ${region}`}
        series={[{ ...chartFields(series), label: level.name, axis: "left" }]}
      />
      {connectedParts(series.points).length > 1 && <p>{t("place.gap")}</p>}
      {bySource(rows).map(([first, ...others]) => (
        <SourceNote
          key={first.source.attribution}
          series={first}
          regions={[first, ...others].map((entry) => entry.region.name)}
        />
      ))}
    </>
  );
}

/** Levels can come from different data sets; each one is named with the regions it covers. */
function bySource(rows: PlaceRow[]): [SeriesView, ...SeriesView[]][] {
  const groups = new Map<string, [SeriesView, ...SeriesView[]]>();
  for (const { series } of rows) {
    if (!series) continue;
    const group = groups.get(series.source.attribution);
    if (group) group.push(series);
    else groups.set(series.source.attribution, [series]);
  }
  return [...groups.values()];
}
