"use client";

import { useTranslations } from "next-intl";
import { shareLower, directionOf } from "@/domain/classify";
import { visiblePoints } from "./chart-options";
import { useSeriesFormat } from "./format";
import { IndicationLine } from "./indication-line";
import { averageOf, indicateSeries } from "./indications";
import type { LineSeries } from "./line-series";
import type { PlaceLevel } from "./place-levels";
import { useRange } from "./range-control";

/** The latest value of a series, judged by the chosen range. `level`: whose value it is, if not that of the place itself. */
export function SeriesLine({
  name,
  series,
  level,
}: {
  name: string;
  series: LineSeries | null;
  level?: PlaceLevel;
}) {
  const t = useTranslations();
  const format = useSeriesFormat();
  const range = useRange();
  const reading = useReading(series);
  const latest = series?.points.at(-1);
  if (!series || !latest) {
    return (
      <IndicationLine
        name={name}
        indication={{ mark: null, reason: "unavailable" }}
      />
    );
  }
  return (
    <IndicationLine
      name={name}
      value={
        <>
          <strong>{format.value(latest.value, series)}</strong>{" "}
          {format.period(latest.period, series.frequency)}
          {latest.provisional && ` (${t("provisional")})`}
          {level && ` · ${level.name} (${t(`place.levels.${level.label}`)})`}
          {series.stale && ` · ${t("stale")}`}
        </>
      }
      note={reading}
      indication={indicateSeries(series, range)}
    />
  );
}

/** What the overview says about a series behind its help icon, for the details. */
export function SeriesReading({ series }: { series: LineSeries }) {
  const t = useTranslations("overview.reasons");
  const reading = useReading(series);
  const { reason } = indicateSeries(series, useRange());
  return (
    <p>
      {reading && <>{reading} · </>}
      {t(reason)}
    </p>
  );
}

/** Place of the latest value and trend within the chosen range, if its values can be compared. */
function useReading(series: LineSeries | null): string | null {
  const t = useTranslations();
  const format = useSeriesFormat();
  const points = visiblePoints([series?.points ?? []], useRange())[0] ?? [];
  const first = points[0];
  // The basis of the number of inhabitants changed, so its values cannot be compared.
  if (
    !series ||
    !first ||
    points.length < 2 ||
    series.indicator === "inhabitants"
  ) {
    return null;
  }
  const reading = t("overview.reading", {
    period: format.period(first.period, series.frequency),
    percent: Math.round(shareLower(points) * 100),
    trend: t(
      `classification.trend.${directionOf(points, series.flatThreshold)}`,
    ),
  });
  // Without this, yearly growth is easily taken for that of one quarter.
  return series.indicator === "gdp_growth"
    ? t("overview.growthReading", {
        reading,
        average: format.value(averageOf(points), series),
      })
    : reading;
}
