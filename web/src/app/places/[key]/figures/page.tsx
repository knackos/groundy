import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { chartFields } from "@/components/chart-fields";
import { connectedParts } from "@/components/chart-options";
import { IndicatorNote } from "@/components/indicator-note";
import { lineSeries } from "@/components/line-series";
import { OverviewLink } from "@/components/overview-link";
import {
  placeLevels,
  type PlaceLevel,
  type PlaceRow,
} from "@/components/place-levels";
import { PlaceSearch } from "@/components/place-search";
import { PlaceTable } from "@/components/place-table";
import { RangeControl } from "@/components/range-control";
import { Section, Unavailable } from "@/components/section";
import { SeriesChart } from "@/components/series-chart";
import { SeriesReading } from "@/components/series-line";
import { SourceNote } from "@/components/source-note";
import type { SeriesView } from "@/read";
import type { RegionalIndicator } from "@/sources/catalogue";
import { loadPlace } from "../../../load-place";
import { loadPlaceRows, PLACE_INDICATORS } from "../../../load-place-rows";
import { placeHref } from "../../href";

type Props = PageProps<"/places/[key]/figures">;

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
      <OverviewLink href={placeHref(place.municipality.key)} />
      <h1>{place.municipality.name}</h1>
      <RangeControl />
      {PLACE_INDICATORS.map((indicator) => (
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
  const rows = await loadPlaceRows(indicator, levels);
  return <FigureDetails indicator={indicator} rows={rows} />;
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
      <SeriesReading series={lineSeries(series)} />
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
