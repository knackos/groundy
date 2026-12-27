import { describe, expect, test } from "vitest";
import type { Point } from "@/domain/types";
import { repeat, series } from "../../test/points";
import { buildChartOptions } from "./chart-options";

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
  data: [string, number][];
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
    ["5y", 20, "2021-07-01"],
    ["10y", 40, "2016-07-01"],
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
      "2022-01-01",
      "2021-11-01",
    ]);
  });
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
    expect(line?.data[0]?.[0]).toBe("2021-07-01");
    expect(line?.data[0]?.[1]).toBeCloseTo(6, 6);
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
    expect(line?.data).toHaveLength(20);
    expect(line?.data[0]).toEqual(["2021-07-01", (3 + 4 + 5 + 6) / 4]);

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
    [{ xAxis: "2015-01-01" }, { xAxis: "2015-07-01" }],
    [{ xAxis: "2016-10-01" }, { xAxis: "2017-01-01" }],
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
});
