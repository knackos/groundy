"use client";

import type { EChartsType } from "echarts/core";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { Point } from "@/domain/types";
import {
  buildChartOptions,
  CHART_COLORS,
  visiblePoints,
  type ChartSeries,
  type Range,
  type TrendMode,
} from "./chart-options";
import { DataTable, type TableSeries } from "./data-table";
import { useSeriesFormat } from "./format";

const RANGES: Range[] = ["5y", "10y", "all"];
const TRENDS: TrendMode[] = ["off", "auto", "average", "draw"];

type Drawing = { from?: Point; to?: Point };

/** Line chart with range, trend tools and a table of the same values. */
export function SeriesChart({
  name,
  series,
  highlighted,
}: {
  name: string;
  series: (ChartSeries & TableSeries)[];
  highlighted?: string[];
}) {
  const t = useTranslations("chart");
  const tAll = useTranslations();
  const format = useSeriesFormat();
  const [range, setRange] = useState<Range>("all");
  const [trend, setTrend] = useState<TrendMode>("off");
  const [drawing, setDrawing] = useState<Drawing>({});
  const [chart, setChart] = useState<EChartsType | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const dark = useDarkMode();

  const marked = useMemo(
    () => highlighted && new Set(highlighted),
    [highlighted],
  );
  const visible = useMemo(
    () =>
      visiblePoints(
        series.map((entry) => entry.points),
        range,
      ),
    [series, range],
  );
  const drawable = useMemo(() => visible[0] ?? [], [visible]);
  const main = series[0];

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

  useEffect(() => {
    if (!chart) return;
    const { from, to } = drawing;
    chart.setOption(
      buildChartOptions({
        series,
        range,
        trend,
        drawn: from && to && { from, to },
        highlighted: marked,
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
            return point.provisional
              ? `${line} (${tAll("provisional")})`
              : line;
          },
        },
      }),
      { notMerge: true },
    );
  }, [chart, series, range, trend, drawing, marked, dark, t, tAll, format]);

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
      if (point) setDrawing((current) => addPoint(current, point));
    };
    surface.on("click", onClick);
    return () => surface.off("click", onClick);
  }, [chart, trend, drawable]);

  const pointSelect = (end: "from" | "to", label: string) => (
    <label>
      {label}
      <select
        value={drawing[end]?.period ?? ""}
        onChange={({ target }) => {
          const point = drawable.find((p) => p.period === target.value);
          setDrawing((current) => ({ ...current, [end]: point }));
        }}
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
          legend={t("range")}
          options={RANGES.map((value) => [value, t(`ranges.${value}`)])}
          value={range}
          onChange={(value) => {
            setRange(value);
            setDrawing({}); // its points may no longer be visible
          }}
        />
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

function Choice<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: [T, string][];
  value: T;
  onChange: (value: T) => void;
}) {
  const group = useId();
  return (
    <fieldset>
      <legend>{legend}</legend>
      {options.map(([option, label]) => (
        <label key={option}>
          <input
            type="radio"
            name={group}
            checked={option === value}
            onChange={() => onChange(option)}
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

/** The first click sets the start, the second the end, the third starts a new line. */
function addPoint({ from, to }: Drawing, point: Point): Drawing {
  if (!from || to) return { from: point };
  return point.period === from.period ? { from } : { from, to: point };
}

function nearest(points: Point[], time: number): Point | undefined {
  const distance = (point: Point) => Math.abs(Date.parse(point.period) - time);
  return points.reduce<Point | undefined>(
    (best, point) => (best && distance(best) <= distance(point) ? best : point),
    undefined,
  );
}

const DARK_QUERY = "(prefers-color-scheme: dark)";

function useDarkMode(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(DARK_QUERY);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(DARK_QUERY).matches,
    () => false,
  );
}
