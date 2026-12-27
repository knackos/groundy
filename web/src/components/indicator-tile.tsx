import Link from "next/link";
import { useTranslations } from "next-intl";
import { visiblePoints } from "./chart-options";
import { monthNumber } from "@/domain/period";
import type { Point } from "@/domain/types";
import type { SeriesView } from "@/read/market-reader";
import { useSeriesFormat } from "./format";
import { Unavailable } from "./section";
import { SourceNote } from "./source-note";
import type { TileKey } from "./tile-layout";

/** Name, latest value, neutral reading and a small curve of the last ten years. */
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
          <Sparkline points={visiblePoints([series.points], "10y")[0] ?? []} />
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
              prozent: Math.round(classification.shareLower * 100),
              trend: t(`classification.trend.${classification.trend}`),
            })
          : t("classification.none")}
      </p>
    </>
  );
}

function Sparkline({ points }: { points: Point[] }) {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || first === last) return null;
  const values = points.map((point) => point.value);
  const low = Math.min(...values);
  const height = Math.max(...values) - low || 1;
  const start = monthNumber(first.period);
  const width = monthNumber(last.period) - start;
  const path = points
    .map((point) => {
      const x = ((monthNumber(point.period) - start) / width) * 100;
      const y = 38 - ((point.value - low) / height) * 36;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
  return (
    <svg
      className="sparkline"
      viewBox="0 0 100 40"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline points={path} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
