"use client";

import { useTranslations } from "next-intl";
import { shareLower, directionOf } from "@/domain/classify";
import type { SeriesView } from "@/read/market-reader";
import { visiblePoints } from "./chart-options";
import { useSeriesFormat } from "./format";
import { IndicationLine } from "./indication-line";
import { indicateSeries } from "./indications";
import type { PlaceLevel } from "./place-levels";
import { useRange } from "./range-control";

export type LineSeries = Pick<
  SeriesView,
  | "indicator"
  | "points"
  | "frequency"
  | "unit"
  | "decimals"
  | "flatThreshold"
  | "stale"
>;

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
  const points = visiblePoints([series?.points ?? []], range)[0] ?? [];
  const first = points[0];
  const latest = points.at(-1);
  if (!series || !first || !latest) {
    return (
      <IndicationLine
        name={name}
        indication={{ mark: null, reason: "unavailable" }}
      />
    );
  }
  // The basis of the number of inhabitants changed, so its values cannot be compared.
  const comparable = first !== latest && series.indicator !== "inhabitants";
  const notes = [
    series.stale && t("stale"),
    comparable &&
      t("overview.reading", {
        period: format.period(first.period, series.frequency),
        percent: Math.round(shareLower(points) * 100),
        trend: t(
          `classification.trend.${directionOf(points, series.flatThreshold)}`,
        ),
      }),
  ].filter(Boolean);
  return (
    <IndicationLine
      name={name}
      value={
        <>
          <strong>{format.value(latest.value, series)}</strong>{" "}
          {format.period(latest.period, series.frequency)}
          {latest.provisional && ` (${t("provisional")})`}
          {level && ` · ${level.name} (${t(`place.levels.${level.label}`)})`}
        </>
      }
      note={notes.join(" · ")}
      indication={indicateSeries(series, range)}
    />
  );
}
