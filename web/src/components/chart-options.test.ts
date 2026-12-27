import { describe, expect, test } from "vitest";
import type { Point } from "@/domain/types";
import { repeat, series } from "../../test/points";
import {
  buildChartOptions,
  CHART_COLORS,
  connectedParts,
  legendEntries,
  parseRange,
  visiblePoints,
} from "./chart-options";

const quarters = series("2005-01-01", 3, repeat(100, 86)); // to 2026-04-01
const months = series("2003-01-01", 1, repeat(4, 286)); // to 2026-10-01
const left = (points: Point[]) => ({
  label: "Index",
  points,
  axis: "left" as const,
});
const right = (points: Point[]) => ({
  label: "Zins",
  points,
  axis: "right" as const,
});

type Drawn = {
  id: string;
  data: [string, number | null][];
  yAxisIndex: number;
  markArea?: { data: { xAxis: string }[][] };
};
const drawnSeries = (options: ReturnType<typeof buildChartOptions>) =>
  options.series as unknown as Drawn[];
const trends = (options: ReturnType<typeof buildChartOptions>) =>
  drawnSeries(options).filter(({ id }) => id.startsWith("trend"));
const periods = (entry?: Drawn) => entry?.data.map(([period]) => period) ?? [];

describe("range", () => {
  test.each([
    ["1y", 5, "2025-04-01"],
    ["2y", 9, "2024-04-01"],
    ["5y", 21, "2021-04-01"],
    ["10y", 41, "2016-04-01"],
    ["all", 86, "2005-01-01"],
  ] as const)("%s shows %i quarters", (range, count, first) => {
    const options = buildChartOptions({
      series: [left(quarters)],
      range,
      trend: "off",
    });
    const shown = periods(drawnSeries(options)[0]);
    expect(shown).toHaveLength(count);
    expect(shown[0]).toBe(first);
    expect(shown.at(-1)).toBe("2026-04-01");
  });

  test("cuts all series at the same date", () => {
    const options = buildChartOptions({
      series: [left(quarters), right(months)],
      range: "5y",
      trend: "off",
    });
    // Counted from October 2026, the latest value of both.
    expect(drawnSeries(options).map((entry) => periods(entry)[0])).toEqual([
      "2021-10-01",
      "2021-10-01",
    ]);
  });
});

describe("short ranges", () => {
  const first = (points?: Point[]) => points?.[0]?.period;

  test("count monthly values back from the latest one", () => {
    const [half] = visiblePoints([months], "6m");
    expect(half).toHaveLength(7);
    expect(first(half)).toBe("2026-04-01");
  });

  test("always keep the last two values, so that there is a line to see", () => {
    const [month] = visiblePoints([months], "1m");
    expect(month?.map(({ period }) => period)).toEqual([
      "2026-09-01",
      "2026-10-01",
    ]);
    const [quarterly, monthly] = visiblePoints([quarters, months], "6m");
    expect(quarterly?.map(({ period }) => period)).toEqual([
      "2026-01-01",
      "2026-04-01",
    ]);
    expect(monthly).toHaveLength(7);
  });
});

test("a stored range is used only if it is known", () => {
  expect(parseRange("6m")).toBe("6m");
  for (const raw of [null, "", "3y", "toString"]) {
    expect(parseRange(raw)).toBe("10y");
  }
});

test("each series keeps the colour of its slot, whatever else is shown", () => {
  const options = buildChartOptions({
    series: [{ ...left(quarters), slot: 4 }, right(months)],
    range: "all",
    trend: "auto",
  });
  const { series: colors } = CHART_COLORS.light;
  expect(legendEntries(options)).toEqual([
    { name: "Index", color: colors[4], dashed: false },
    { name: "Zins", color: colors[1], dashed: false },
    { name: "Index", color: colors[4], dashed: true },
    { name: "Zins", color: colors[1], dashed: true },
  ]);
});

test("a baseline runs across the visible range", () => {
  const options = buildChartOptions({
    series: [left(quarters)],
    range: "5y",
    trend: "off",
    baseline: { value: 100, label: "Durchschnitt" },
  });
  expect(
    drawnSeries(options).find(({ id }) => id === "baseline")?.data,
  ).toEqual([
    ["2021-04-01", 100],
    ["2026-04-01", 100],
  ]);
  expect(legendEntries(options).map(({ name }) => name)).toEqual([
    "Index",
    "Durchschnitt",
  ]);
});

test("two series get an axis each, one series has a single axis", () => {
  const two = buildChartOptions({
    series: [left(quarters), right(months)],
    range: "all",
    trend: "off",
  });
  expect(two.yAxis).toHaveLength(2);
  expect(drawnSeries(two).map((entry) => entry.yAxisIndex)).toEqual([0, 1]);
  const one = buildChartOptions({
    series: [left(quarters)],
    range: "all",
    trend: "off",
  });
  expect(one.yAxis).toHaveLength(1);
});

describe("trend", () => {
  const rising = series(
    "2020-01-01",
    3,
    Array.from({ length: 26 }, (_, i) => i),
  );

  test("off draws no trend line", () => {
    const options = buildChartOptions({
      series: [left(rising)],
      range: "all",
      trend: "off",
    });
    expect(trends(options)).toEqual([]);
  });

  test("automatic: a straight line that ends on the last period", () => {
    const [line] = trends(
      buildChartOptions({ series: [left(rising)], range: "5y", trend: "auto" }),
    );
    expect(line?.data).toHaveLength(2);
    expect(line?.data[0]?.[0]).toBe("2021-04-01");
    expect(line?.data[0]?.[1]).toBeCloseTo(5, 6);
    expect(line?.data[1]?.[0]).toBe("2026-04-01");
    expect(line?.data[1]?.[1]).toBeCloseTo(25, 6);
  });

  test("average: over a year, using values from before the visible range", () => {
    const [line] = trends(
      buildChartOptions({
        series: [left(rising)],
        range: "5y",
        trend: "average",
      }),
    );
    expect(line?.data).toHaveLength(21);
    expect(line?.data[0]).toEqual(["2021-04-01", (2 + 3 + 4 + 5) / 4]);

    const rate = months.map((point, i) => ({ ...point, value: i }));
    const [monthly] = trends(
      buildChartOptions({
        series: [left(rate)],
        range: "all",
        trend: "average",
      }),
    );
    expect(monthly?.data[0]).toEqual(["2003-12-01", 5.5]);
  });

  test("drawn: connects the two chosen points in time order", () => {
    const options = buildChartOptions({
      series: [left(rising)],
      range: "all",
      trend: "draw",
      drawn: {
        from: { period: "2024-01-01", value: 16 },
        to: { period: "2021-01-01", value: 4 },
      },
    });
    expect(trends(options)[0]?.data).toEqual([
      ["2021-01-01", 4],
      ["2024-01-01", 16],
    ]);
  });

  test("nothing is drawn before two points are chosen or for empty series", () => {
    const pending = buildChartOptions({
      series: [left(rising)],
      range: "all",
      trend: "draw",
    });
    expect(trends(pending)).toEqual([]);
    const empty = buildChartOptions({
      series: [left([])],
      range: "5y",
      trend: "auto",
    });
    expect(trends(empty)).toEqual([]);
  });
});

test("neighbouring highlighted quarters become one band", () => {
  const options = buildChartOptions({
    series: [left(quarters)],
    range: "all",
    trend: "off",
    highlighted: new Set(["2015-01-01", "2015-04-01", "2016-10-01"]),
  });
  expect(drawnSeries(options)[0]?.markArea?.data).toEqual([
    [{ xAxis: "2014-11-16" }, { xAxis: "2015-05-16" }],
    [{ xAxis: "2016-08-16" }, { xAxis: "2016-11-16" }],
  ]);
});

test("a band around the first or last value ends with the chart", () => {
  const options = buildChartOptions({
    series: [left(quarters)],
    range: "1m",
    trend: "off",
    highlighted: new Set(["2026-04-01"]),
  });
  expect(drawnSeries(options)[0]?.markArea?.data).toEqual([
    [{ xAxis: "2026-02-15" }, { xAxis: "2026-04-01" }],
  ]);
});

test("two lines are named directly, so that colour is not the only difference", () => {
  const names = (entries: Parameters<typeof buildChartOptions>[0]["series"]) =>
    (
      buildChartOptions({ series: entries, range: "all", trend: "auto" })
        .series as { id: string; endLabel?: { formatter: string } }[]
    )
      .filter(({ id }) => id.startsWith("data"))
      .map(({ endLabel }) => endLabel?.formatter);
  expect(names([left(quarters), right(months)])).toEqual(["Index", "Zins"]);
  expect(names([left(quarters)])).toEqual([undefined]);
  // More names would cover each other at the end of the lines; the legend has them all.
  expect(names([1, 2, 3, 4].map(() => right(months)))).toEqual(
    [1, 2, 3, 4].map(() => undefined),
  );
});

test("axis steps are not finer than the one decimal they are written with", () => {
  const options = buildChartOptions({
    series: [left(quarters), right(months)],
    range: "1m",
    trend: "off",
  });
  expect(options.yAxis).toMatchObject([
    { minInterval: 0.1 },
    { minInterval: 0.1 },
  ]);
});

describe("missing months", () => {
  const point = (period: string, value: number): Point => ({
    period,
    value,
    provisional: false,
  });
  const gappy = [
    point("2025-11-01", 7.9),
    point("2025-12-01", 7.8),
    point("2026-10-01", 7.9),
    point("2026-11-01", 7.9),
  ];

  test("interrupt the line instead of being bridged", () => {
    const options = buildChartOptions({
      series: [left(gappy)],
      range: "all",
      trend: "off",
    });
    expect(drawnSeries(options)[0]?.data).toEqual([
      ["2025-11-01", 7.9],
      ["2025-12-01", 7.8],
      ["2026-01-01", null],
      ["2026-10-01", 7.9],
      ["2026-11-01", 7.9],
    ]);
  });

  test("interrupt the moving average", () => {
    const points = [
      ...series("2023-01-01", 1, repeat(5, 24)),
      ...series("2025-06-01", 1, repeat(6, 14)),
    ];
    const options = buildChartOptions({
      series: [left(points)],
      range: "all",
      trend: "average",
    });
    const [average] = trends(options);
    expect(periods(average)).toContain("2024-12-01");
    expect(average?.data).toContainEqual(["2025-01-01", null]);
    expect(periods(average)).not.toContain("2025-06-01");
    expect(average?.data.at(-1)).toEqual(["2026-07-01", 6]);
  });

  test("do not shift the values of the tooltip", () => {
    const { tooltip } = buildChartOptions({
      series: [left(gappy)],
      range: "all",
      trend: "off",
    });
    const { formatter } = tooltip as {
      formatter: (params: object) => string;
    };
    expect(formatter({ seriesId: "data-0", dataIndex: 3 })).toBe(
      "2026-10-01: 7.9",
    );
    expect(formatter({ seriesId: "data-0", dataIndex: 2 })).toBe("");
  });

  test("split a series into its connected parts", () => {
    expect(connectedParts(gappy).map((part) => part.length)).toEqual([2, 2]);
    expect(connectedParts(quarters)).toHaveLength(1);
    expect(connectedParts([])).toEqual([]);
  });
});
