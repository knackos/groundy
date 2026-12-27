"use client";

import { useTranslations } from "next-intl";
import { monthNumber } from "@/domain/period";
import type { Point } from "@/domain/types";
import { connectedParts, visiblePoints } from "./chart-options";
import type { TableSeries } from "./data-table";
import { useSeriesFormat } from "./format";
import { useRange } from "./range-control";

/** A small curve of the chosen range and what it shows in words. */
export function TileCurve({ series }: { series: Omit<TableSeries, "label"> }) {
  const t = useTranslations("tiles");
  const format = useSeriesFormat();
  const points = visiblePoints([series.points], useRange())[0] ?? [];
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || first === last) return null;
  return (
    <>
      <Sparkline
        points={points}
        all={series.points}
        first={first}
        last={last}
      />
      <p className="tile-range">
        {t("change", {
          from: format.period(first.period, series.frequency),
          fromValue: format.value(first.value, series),
          to: format.period(last.period, series.frequency),
          toValue: format.value(last.value, series),
        })}
      </p>
    </>
  );
}

function Sparkline({
  points,
  all,
  first,
  last,
}: {
  points: Point[];
  /** Every point of the series, to tell which ones are neighbours. */
  all: Point[];
  first: Point;
  last: Point;
}) {
  const values = points.map((point) => point.value);
  const low = Math.min(...values);
  const height = Math.max(...values) - low || 1;
  const start = monthNumber(first.period);
  const width = monthNumber(last.period) - start;
  const position = (point: Point) => {
    const x = ((monthNumber(point.period) - start) / width) * 100;
    const y = 38 - ((point.value - low) / height) * 36;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  };
  return (
    <svg
      className="sparkline"
      viewBox="0 0 100 40"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {connectedParts(points, all).map((part) => (
        <polyline
          key={part[0]?.period}
          points={part.map(position).join(" ")}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
