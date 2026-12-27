import Link from "next/link";
import { useTranslations } from "next-intl";
import type { SeriesView } from "@/read/market-reader";
import { chartFields } from "./chart-fields";
import { useSeriesFormat } from "./format";
import { Unavailable } from "./section";
import { SourceNote } from "./source-note";
import { TileCurve } from "./tile-curve";
import type { TileKey } from "./tile-layout";

/** Name, latest value, neutral reading and a small curve of the chosen range. */
export function IndicatorTile({
  indicator,
  href,
  series,
}: {
  indicator: TileKey;
  href: string;
  series: SeriesView | null;
}) {
  return (
    <>
      <TileHeading indicator={indicator} href={href} />
      {series ? (
        <>
          <LatestValue series={series} />
          <TileCurve series={chartFields(series)} />
          <SourceNote series={series} />
        </>
      ) : (
        <Unavailable />
      )}
    </>
  );
}

export function TileHeading({
  indicator,
  href,
}: {
  indicator: TileKey;
  href: string;
}) {
  const t = useTranslations("indicators");
  return (
    <h3>
      <Link href={href} prefetch={false}>
        {t(indicator)}
      </Link>
    </h3>
  );
}

/** Latest value with its period and its place in the last ten years, without judging it. */
export function LatestValue({ series }: { series: SeriesView }) {
  const t = useTranslations();
  const format = useSeriesFormat();
  const latest = series.points.at(-1);
  if (!latest) return null;
  const { classification } = series;
  return (
    <>
      <p className="latest-value">
        <strong>{format.value(latest.value, series)}</strong>{" "}
        {format.period(latest.period, series.frequency)}
        {latest.provisional && ` (${t("provisional")})`}
      </p>
      <p>
        {classification
          ? t("classification.text", {
              percent: Math.round(classification.shareLower * 100),
              trend: t(`classification.trend.${classification.trend}`),
            })
          : t(
              series.indicator === "inhabitants"
                ? "classification.break"
                : "classification.none",
            )}
      </p>
    </>
  );
}
