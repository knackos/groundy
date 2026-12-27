import type { LineSeriesOption } from "echarts/charts";
import type {
  GridComponentOption,
  LegendComponentOption,
  MarkAreaComponentOption,
  TooltipComponentOption,
} from "echarts/components";
import type { ComposeOption } from "echarts/core";
import { addMonths, monthNumber } from "@/domain/period";
import { linearTrend, movingAverage } from "@/domain/trend";
import type { Point } from "@/domain/types";

export type EChartsOption = ComposeOption<
  | LineSeriesOption
  | GridComponentOption
  | LegendComponentOption
  | MarkAreaComponentOption
  | TooltipComponentOption
>;

export type TrendMode = "off" | "auto" | "average" | "draw";
export type Range = "5y" | "10y" | "all";
export type DrawnLine = {
  from: { period: string; value: number };
  to: { period: string; value: number };
};
export type ChartSeries = {
  label: string;
  points: Point[];
  axis: "left" | "right";
  /** Written above the axis if there are two; the label if missing. */
  axisName?: string;
};

export type ChartColors = {
  series: [string, string];
  text: string;
  grid: string;
  highlight: string;
  surface: string;
};

/** Selected for each background, not inverted; checked for colour vision deficiencies. */
export const CHART_COLORS: Record<"light" | "dark", ChartColors> = {
  light: {
    series: ["#257de0", "#d9590f"],
    text: "#666666",
    grid: "#e7e7e7",
    highlight: "rgba(0, 184, 148, 0.18)",
    surface: "#ffffff",
  },
  dark: {
    series: ["#338ced", "#e76624"],
    text: "#9c9c9c",
    grid: "#303030",
    highlight: "rgba(0, 168, 136, 0.28)",
    surface: "#191919",
  },
};

export type ChartText = {
  trend: (label: string) => string;
  axisValue: (value: number) => string;
  /** Tooltip line for one value of the series at `index`. */
  point: (index: number, point: Point) => string;
};

const PLAIN_TEXT: ChartText = {
  trend: (label) => label,
  axisValue: String,
  point: (_, point) => `${point.period}: ${point.value}`,
};

const RANGE_MONTHS = { "5y": 60, "10y": 120 };
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

/** The points of each series within the range, counted back from the latest value of all. */
export function visiblePoints(series: Point[][], range: Range): Point[][] {
  if (range === "all") return series;
  const latest = series
    .map((points) => points.at(-1)?.period ?? "")
    .reduce((a, b) => (a > b ? a : b), "");
  if (latest === "") return series;
  const before = addMonths(latest, -RANGE_MONTHS[range]);
  return series.map((points) => points.filter((p) => p.period > before));
}

export function buildChartOptions(input: {
  series: ChartSeries[];
  range: Range;
  trend: TrendMode;
  drawn?: DrawnLine;
  highlighted?: Set<string>;
  colors?: ChartColors;
  text?: ChartText;
}): EChartsOption {
  const { series, trend, drawn, highlighted } = input;
  const colors = input.colors ?? CHART_COLORS.light;
  const text = input.text ?? PLAIN_TEXT;
  const visible = visiblePoints(
    series.map((entry) => entry.points),
    input.range,
  );
  const hasRightAxis = series.some((entry) => entry.axis === "right");
  const axisIndex = (entry: ChartSeries) => (entry.axis === "right" ? 1 : 0);

  const lines = series.map((entry, i): LineSeriesOption => {
    const points = visible[i] ?? [];
    return {
      id: `data-${i}`,
      name: entry.label,
      type: "line",
      yAxisIndex: axisIndex(entry),
      data: points.map((point) => [point.period, point.value]),
      showSymbol: false,
      symbol: "circle",
      symbolSize: 8,
      lineStyle: { width: 2, cap: "round", join: "round" },
      itemStyle: { color: colors.series[i] },
      endLabel:
        series.length > 1
          ? {
              show: true,
              formatter: entry.label,
              align: "right",
              verticalAlign: "bottom",
              offset: [-4, -8],
              color: colors.text,
              fontWeight: "bold",
              textBorderColor: colors.surface,
              textBorderWidth: 3,
            }
          : undefined,
      labelLayout: { moveOverlap: "shiftY" },
      markArea:
        i === 0 && highlighted?.size
          ? {
              silent: true,
              itemStyle: { color: colors.highlight },
              data: bands(points, highlighted),
            }
          : undefined,
    };
  });

  const trends = series.flatMap((entry, i): LineSeriesOption[] => {
    const data = trendData(trend, entry.points, visible[i] ?? [], () =>
      i === 0 ? drawn : undefined,
    );
    if (data.length === 0) return [];
    return [
      {
        id: `trend-${i}`,
        name: text.trend(entry.label),
        type: "line",
        yAxisIndex: axisIndex(entry),
        data,
        showSymbol: false,
        silent: true,
        tooltip: { show: false },
        lineStyle: {
          width: 1.5,
          type: i === 0 ? "dashed" : "dotted",
          color: colors.text,
        },
        itemStyle: { color: colors.text },
      },
    ];
  });

  const names = [...lines, ...trends].map((line) => String(line.name));
  const yAxis = (side: "left" | "right") => {
    const owner = series.find((entry) => entry.axis === side);
    return {
      type: "value" as const,
      position: side,
      scale: true,
      name: hasRightAxis ? (owner?.axisName ?? owner?.label) : undefined,
      nameTextStyle: {
        color: colors.text,
        align: side,
      },
      axisLabel: { color: colors.text, formatter: text.axisValue },
      splitLine: {
        show: side === "left",
        lineStyle: { color: colors.grid },
      },
    };
  };

  return {
    animation: false,
    textStyle: { fontFamily: "system-ui, sans-serif" },
    grid: {
      left: 8,
      right: 8,
      top: hasRightAxis ? 36 : 16,
      bottom: names.length > 1 ? 40 : 8,
      outerBoundsMode: "same",
      outerBoundsContain: "axisLabel",
    },
    legend: {
      show: names.length > 1,
      data: names,
      bottom: 0,
      selectedMode: false,
      textStyle: { color: colors.text },
    },
    tooltip: {
      trigger: "axis",
      confine: true,
      backgroundColor: colors.surface,
      borderColor: colors.grid,
      textStyle: { color: colors.text },
      axisPointer: { type: "line", lineStyle: { color: colors.text } },
      formatter: (params) =>
        (Array.isArray(params) ? params : [params])
          .flatMap(({ seriesId, dataIndex }) => {
            const i = Number(/^data-(\d+)$/.exec(seriesId ?? "")?.[1] ?? NaN);
            const point = visible[i]?.[dataIndex];
            return point ? [text.point(i, point)] : [];
          })
          .join("<br>"),
    },
    xAxis: {
      type: "time",
      minInterval: YEAR_MS,
      axisLabel: { color: colors.text, formatter: "{yyyy}", hideOverlap: true },
      axisLine: { lineStyle: { color: colors.grid } },
      splitLine: { show: false },
    },
    yAxis: hasRightAxis ? [yAxis("left"), yAxis("right")] : [yAxis("left")],
    series: [...lines, ...trends],
  };
}

function trendData(
  mode: TrendMode,
  all: Point[],
  visible: Point[],
  drawnLine: () => DrawnLine | undefined,
): [string, number][] {
  const first = visible[0];
  const last = visible.at(-1);
  if (mode === "off" || !first || !last || first === last) return [];

  if (mode === "auto") {
    const { start, end } = linearTrend(visible);
    return [
      [first.period, start],
      [last.period, end],
    ];
  }
  if (mode === "average") {
    // Averaged before cutting, so that the line covers the whole visible range.
    return movingAverage(all, valuesPerYear(all))
      .filter((point) => point.period >= first.period)
      .map((point) => [point.period, point.value]);
  }
  const drawn = drawnLine();
  if (!drawn) return [];
  return [drawn.from, drawn.to]
    .toSorted((a, b) => (a.period < b.period ? -1 : 1))
    .map(({ period, value }) => [period, value]);
}

/** 12 for monthly and 4 for quarterly values. */
export function valuesPerYear(points: Point[]): number {
  return 12 / monthsBetweenPoints(points);
}

function monthsBetweenPoints(points: Point[]): number {
  const gaps = points
    .slice(1)
    .map(
      (point, i) =>
        monthNumber(point.period) - monthNumber(points[i]?.period ?? ""),
    );
  return gaps.length === 0 ? 12 : Math.min(...gaps);
}

/** Start and end of each run of neighbouring highlighted periods. */
function bands(
  points: Point[],
  highlighted: Set<string>,
): [{ xAxis: string }, { xAxis: string }][] {
  const step = monthsBetweenPoints(points);
  const result: [{ xAxis: string }, { xAxis: string }][] = [];
  for (const { period } of points) {
    if (!highlighted.has(period)) continue;
    const end = { xAxis: addMonths(period, step) };
    const previous = result.at(-1);
    if (previous?.[1].xAxis === period) previous[1] = end;
    else result.push([{ xAxis: period }, end]);
  }
  return result;
}
