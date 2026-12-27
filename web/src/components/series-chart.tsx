"use client";

import type { EChartsType } from "echarts/core";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { cheapPeriods } from "@/domain/affordability";
import type { Point } from "@/domain/types";
import {
  buildChartOptions,
  CHART_COLORS,
  legendEntries,
  visiblePoints,
  type Baseline,
  type ChartSeries,
  type TrendMode,
} from "./chart-options";
import { Choice } from "./choice";
import { DataTable, type TableSeries } from "./data-table";
import { useSeriesFormat } from "./format";
import { useRange } from "./range-control";
import { useDarkMode } from "./use-dark-mode";

const TRENDS: TrendMode[] = ["off", "auto", "average", "draw"];

type Drawing = { from?: Point; to?: Point };
type DrawnPeriods = { from?: string; to?: string };

/** Line chart of the chosen range with trend tools and a table of the same values. */
export function SeriesChart({
  name,
  series,
  highlightCheap = false,
  baseline,
}: {
  name: string;
  series: (ChartSeries & TableSeries)[];
  /** Marks the lowest values of the first series within the chosen range. */
  highlightCheap?: boolean;
  baseline?: Baseline;
}) {
  const t = useTranslations("chart");
  const tAll = useTranslations();
  const format = useSeriesFormat();
  const range = useRange();
  const [trend, setTrend] = useState<TrendMode>("off");
  const [ends, setEnds] = useState<DrawnPeriods>({});
  const [chart, setChart] = useState<EChartsType | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const dark = useDarkMode();

  const visible = useMemo(
    () =>
      visiblePoints(
        series.map((entry) => entry.points),
        range,
      ),
    [series, range],
  );
  const drawable = useMemo(() => visible[0] ?? [], [visible]);
  const marked = useMemo(
    () => (highlightCheap ? cheapPeriods(drawable) : undefined),
    [highlightCheap, drawable],
  );
  const main = series[0];
  // Looked up each time, because range and first series can change from outside.
  const drawing = useMemo((): Drawing => {
    const find = (period?: string) =>
      drawable.find((point) => point.period === period);
    return { from: find(ends.from), to: find(ends.to) };
  }, [drawable, ends]);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let disposed = false;
    let created: EChartsType | undefined;
    const observer = new ResizeObserver(() => created?.resize());
    void import("./echarts").then(({ init }) => {
      if (disposed) return;
      created = init(element, undefined, { renderer: "svg" });
      observer.observe(element);
      setChart(created);
    });
    return () => {
      disposed = true;
      observer.disconnect();
      created?.dispose();
      setChart(null);
    };
  }, []);

  const options = useMemo(() => {
    const { from, to } = drawing;
    return buildChartOptions({
      series,
      range,
      trend,
      drawn: from && to && { from, to },
      highlighted: marked,
      baseline,
      colors: CHART_COLORS[dark ? "dark" : "light"],
      text: {
        trend: (label) =>
          trend === "off" ? label : t(`trendNames.${trend}`, { label }),
        axisValue: (value) => format.number(value, value % 1 === 0 ? 0 : 1),
        point: (index, point) => {
          const entry = series[index];
          if (!entry) return "";
          const line = t("point", {
            label: entry.label,
            period: format.period(point.period, entry.frequency),
            value: format.value(point.value, entry),
          });
          return point.provisional ? `${line} (${tAll("provisional")})` : line;
        },
      },
    });
  }, [series, range, trend, drawing, marked, baseline, dark, t, tAll, format]);
  const legend = legendEntries(options);

  useEffect(() => {
    chart?.setOption(options, { notMerge: true });
  }, [chart, options]);

  useEffect(() => {
    if (!chart || trend !== "draw") return;
    const surface = chart.getZr();
    const onClick = ({
      offsetX,
      offsetY,
    }: {
      offsetX: number;
      offsetY: number;
    }) => {
      if (!chart.containPixel("grid", [offsetX, offsetY])) return;
      const time = Number(chart.convertFromPixel({ xAxisIndex: 0 }, offsetX));
      const point = nearest(drawable, time);
      if (point) setEnds(addPoint(drawing, point.period));
    };
    surface.on("click", onClick);
    return () => surface.off("click", onClick);
  }, [chart, trend, drawable, drawing]);

  const pointSelect = (end: "from" | "to", label: string) => (
    <label>
      {label}
      <select
        value={drawing[end]?.period ?? ""}
        onChange={({ target }) =>
          setEnds({
            from: drawing.from?.period,
            to: drawing.to?.period,
            [end]: target.value,
          })
        }
      >
        <option value="">{t("drawNone")}</option>
        {main &&
          drawable.map(({ period }) => (
            <option key={period} value={period}>
              {format.period(period, main.frequency)}
            </option>
          ))}
      </select>
    </label>
  );

  return (
    <div className="chart">
      <div className="chart-controls">
        <Choice
          legend={t("trend")}
          options={TRENDS.map((value) => [value, t(`trends.${value}`)])}
          value={trend}
          onChange={setTrend}
        />
      </div>
      {trend === "draw" && main && (
        <div className="chart-drawing">
          <p>{t("drawHelp", { label: main.label })}</p>
          {pointSelect("from", t("drawFrom"))}
          {pointSelect("to", t("drawTo"))}
          <p role="status">
            {drawing.from &&
              drawing.to &&
              t("drawn", {
                from: format.period(drawing.from.period, main.frequency),
                fromValue: format.value(drawing.from.value, main),
                to: format.period(drawing.to.period, main.frequency),
                toValue: format.value(drawing.to.value, main),
              })}
          </p>
        </div>
      )}
      <div
        ref={container}
        className="chart-canvas"
        role="img"
        aria-label={name}
      />
      {legend.length > 1 && (
        <ul className="chart-legend">
          {legend.map((line, i) => (
            <li key={i}>
              <span
                className="chart-legend-line"
                style={{
                  borderTopColor: line.color,
                  borderTopStyle: line.dashed ? "dashed" : "solid",
                }}
              />
              {line.name}
            </li>
          ))}
        </ul>
      )}
      <DataTable
        series={series.map((entry, i) => ({
          ...entry,
          points: visible[i] ?? [],
        }))}
        highlighted={marked}
      />
    </div>
  );
}

/** The first click sets the start, the second the end, the third starts a new line. */
function addPoint({ from, to }: Drawing, period: string): DrawnPeriods {
  if (!from || to) return { from: period };
  return { from: from.period, to: period === from.period ? undefined : period };
}

function nearest(points: Point[], time: number): Point | undefined {
  const distance = (point: Point) => Math.abs(Date.parse(point.period) - time);
  return points.reduce<Point | undefined>(
    (best, point) => (best && distance(best) <= distance(point) ? best : point),
    undefined,
  );
}
