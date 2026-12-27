import type { LineSeriesOption } from "echarts/charts";
import type {
  GridComponentOption,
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
  | MarkAreaComponentOption
  | TooltipComponentOption
>;

export type TrendMode = "off" | "auto" | "average" | "draw";
export const RANGES = ["1m", "6m", "1y", "2y", "5y", "10y", "all"] as const;
export type Range = (typeof RANGES)[number];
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
  /** Position of its colour in the palette; its position in the chart if missing. */
  slot?: number;
};

/** A level to compare the values of the left axis with. */
export type Baseline = { value: number; label: string };

export type ChartColors = {
  series: string[];
  text: string;
  grid: string;
  highlight: string;
  surface: string;
};

/** Selected for each background, not inverted; checked for colour vision deficiencies. */
export const CHART_COLORS: Record<"light" | "dark", ChartColors> = {
  light: {
    series: ["#257de0", "#d9590f", "#8f148f", "#38946f", "#833421", "#431fd6"],
    text: "#666666",
    grid: "#e7e7e7",
    highlight: "rgba(0, 184, 148, 0.18)",
    surface: "#ffffff",
  },
  dark: {
    series: ["#338ced", "#e76624", "#c431a6", "#43b185", "#8f5e14", "#7e3be3"],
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

const RANGE_MONTHS = {
  "1m": 1,
  "6m": 6,
  "1y": 12,
  "2y": 24,
  "5y": 60,
  "10y": 120,
};
const DAY_MS = 24 * 60 * 60 * 1000;
/** Up to this many points, each one is marked. */
const FEW_POINTS = 13;
/** With more lines, the names at their ends would cover each other. */
const MAX_END_LABELS = 3;

/** The default matches the ten years that the classification of a value refers to. */
export function parseRange(raw: string | null): Range {
  return RANGES.find((range) => range === raw) ?? "10y";
}

/**
 * The points of each series within the range, counted back from the latest value of all.
 * At least the last two, because quarterly values would otherwise vanish from short ranges.
 */
export function visiblePoints(series: Point[][], range: Range): Point[][] {
  if (range === "all") return series;
  const latest = series
    .map((points) => points.at(-1)?.period ?? "")
    .reduce((a, b) => (a > b ? a : b), "");
  if (latest === "") return series;
  const start = addMonths(latest, -RANGE_MONTHS[range]);
  return series.map((points) => {
    const recent = points.filter((p) => p.period >= start);
    return recent.length < 2 ? points.slice(-2) : recent;
  });
}

export function buildChartOptions(input: {
  series: ChartSeries[];
  range: Range;
  trend: TrendMode;
  drawn?: DrawnLine;
  highlighted?: Set<string>;
  baseline?: Baseline;
  colors?: ChartColors;
  text?: ChartText;
}): EChartsOption {
  const { series, range, trend, drawn, highlighted, baseline } = input;
  const colors = input.colors ?? CHART_COLORS.light;
  const text = input.text ?? PLAIN_TEXT;
  const visible = visiblePoints(
    series.map((entry) => entry.points),
    range,
  );
  const drawnPoints = visible.map((points, i) =>
    withGaps(points, series[i]?.points ?? points),
  );
  const color = (entry: ChartSeries, i: number) =>
    colors.series[entry.slot ?? i] ?? colors.text;
  const hasRightAxis = series.some((entry) => entry.axis === "right");
  const axisIndex = (entry: ChartSeries) => (entry.axis === "right" ? 1 : 0);

  const lines = series.map((entry, i): LineSeriesOption => {
    const points = visible[i] ?? [];
    return {
      id: `data-${i}`,
      name: entry.label,
      type: "line",
      yAxisIndex: axisIndex(entry),
      data: (drawnPoints[i] ?? []).map(({ period, value }) => [period, value]),
      showSymbol: points.length <= FEW_POINTS,
      symbol: "circle",
      symbolSize: 8,
      lineStyle: { width: 2, cap: "round", join: "round" },
      itemStyle: { color: color(entry, i) },
      endLabel:
        series.length > 1 && series.length <= MAX_END_LABELS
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
    // With several lines, the colour tells which one a trend belongs to.
    const trendColor = series.length > 1 ? color(entry, i) : colors.text;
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
        lineStyle: { width: 1.5, type: "dashed" },
        itemStyle: { color: trendColor },
      },
    ];
  });

  const first = visible[0]?.[0];
  const last = visible[0]?.at(-1);
  const baselines: LineSeriesOption[] =
    baseline && first && last
      ? [
          {
            id: "baseline",
            name: baseline.label,
            type: "line",
            data: [
              [first.period, baseline.value],
              [last.period, baseline.value],
            ],
            showSymbol: false,
            silent: true,
            tooltip: { show: false },
            lineStyle: { width: 1 },
            itemStyle: { color: colors.text },
          },
        ]
      : [];
  const longRange = range === "all" || RANGE_MONTHS[range] > 24;

  const yAxis = (side: "left" | "right") => {
    const owner = series.find((entry) => entry.axis === side);
    return {
      type: "value" as const,
      position: side,
      scale: true,
      minInterval: 0.1, // the labels have one decimal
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
      bottom: 8,
      outerBoundsMode: "same",
      outerBoundsContain: "axisLabel",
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
            const point = drawnPoints[i]?.[dataIndex];
            return point && "provisional" in point
              ? [text.point(i, point)]
              : [];
          })
          .join("<br>"),
    },
    xAxis: {
      type: "time",
      minInterval: (longRange ? 365 : 28) * DAY_MS,
      axisLabel: {
        color: colors.text,
        formatter: longRange ? "{yyyy}" : "{MM}/{yyyy}",
        hideOverlap: true,
      },
      axisLine: { lineStyle: { color: colors.grid } },
      splitLine: { show: false },
    },
    yAxis: hasRightAxis ? [yAxis("left"), yAxis("right")] : [yAxis("left")],
    series: [...lines, ...baselines, ...trends],
  };
}

export type LegendEntry = { name: string; color: string; dashed: boolean };

/** The names of all lines. Written below the chart as text, so that they can wrap. */
export function legendEntries(options: EChartsOption): LegendEntry[] {
  return [options.series ?? []].flat().map((line) => ({
    name: String(line.name),
    color:
      typeof line.itemStyle?.color === "string" ? line.itemStyle.color : "",
    dashed: line.lineStyle?.type === "dashed",
  }));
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

/** Splits points where periods are missing. The usual distance is taken from `all`. */
export function connectedParts(points: Point[], all = points): Point[][] {
  const step = monthsBetweenPoints(all);
  const parts: Point[][] = [];
  let previous: Point | undefined;
  for (const point of points) {
    const connected =
      previous &&
      monthNumber(point.period) - monthNumber(previous.period) <= step;
    if (connected) parts.at(-1)?.push(point);
    else parts.push([point]);
    previous = point;
  }
  return parts;
}

/** Adds an empty value to each gap, so that no line is drawn across it. */
function withGaps(
  points: Point[],
  all: Point[],
): (Point | { period: string; value: null })[] {
  const step = monthsBetweenPoints(all);
  return connectedParts(points, all).flatMap((part, i, parts) => {
    const before = parts[i - 1]?.at(-1);
    return before
      ? [{ period: addMonths(before.period, step), value: null }, ...part]
      : part;
  });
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

/** Start and end of each run of neighbouring highlighted periods, halfway to the next value. */
function bands(
  points: Point[],
  highlighted: Set<string>,
): [{ xAxis: string }, { xAxis: string }][] {
  const result: [{ xAxis: string }, { xAxis: string }][] = [];
  points.forEach(({ period }, i) => {
    if (!highlighted.has(period)) return;
    const start = { xAxis: halfway(points[i - 1]?.period ?? period, period) };
    const end = { xAxis: halfway(period, points[i + 1]?.period ?? period) };
    const previous = result.at(-1);
    if (previous?.[1].xAxis === start.xAxis) previous[1] = end;
    else result.push([start, end]);
  });
  return result;
}

function halfway(from: string, to: string): string {
  return new Date((Date.parse(from) + Date.parse(to)) / 2)
    .toISOString()
    .slice(0, 10);
}
