import { describe, expect, test } from "vitest";
import type { Classification } from "@/domain/classify";
import type { NoiseLevel } from "@/domain/noise";
import type { SeriesView } from "@/read";
import type { IndicatorKey } from "@/sources/catalogue";
import {
  indicateClimate,
  indicateNoise,
  indicateSeries,
  type Mark,
} from "./indications";

function series(
  indicator: IndicatorKey,
  value: number | null,
  trend: Classification["trend"] | null,
): SeriesView {
  return {
    indicator,
    region: { key: "DE", name: "Deutschland", level: "country" },
    frequency: "month",
    unit: "percent",
    decimals: 1,
    points:
      value === null
        ? []
        : [{ period: "2026-11-01", value, provisional: false }],
    source: { name: "", url: "", attribution: "" },
    retrievedAt: "2026-12-27T12:00:00.000Z",
    stale: false,
    classification: trend && { shareLower: 0.5, trend },
  };
}

test.each<[number, Mark]>([
  [95, "favourable"],
  [95.1, "neutral"],
  [104.9, "neutral"],
  [105, "unfavourable"],
])("a burden of %d is %s, whatever its trend", (value, mark) => {
  for (const trend of ["up", "down", "flat", null] as const) {
    expect(indicateSeries(series("affordability_index", value, trend))).toEqual(
      { mark, reason: `burden.${mark}` },
    );
  }
});

describe.each([
  ["mortgage_rate", "rates"],
  ["deposit_rate", "rates"],
  ["pfandbrief_yield", "rates"],
  ["house_price_index", "prices"],
  ["unemployment_rate", "unemployment"],
  ["company_insolvencies", "insolvencies"],
] as const)("%s", (indicator, reason) => {
  test.each([
    ["down", "favourable"],
    ["up", "unfavourable"],
    ["flat", "neutral"],
  ] as const)("%s is %s", (trend, mark) => {
    expect(indicateSeries(series(indicator, 5, trend))).toEqual({
      mark,
      reason: `${reason}.${mark}`,
    });
  });

  test("has no mark without a trend", () => {
    expect(indicateSeries(series(indicator, 5, null))).toEqual({
      mark: null,
      reason: "noTrend",
    });
  });
});

test.each<[number, Mark]>([
  [0.3, "favourable"],
  [0.2, "neutral"],
  [-0.2, "neutral"],
  [-0.3, "unfavourable"],
])("growth of %d %% is %s, whatever its trend", (value, mark) => {
  for (const trend of ["down", null] as const) {
    expect(indicateSeries(series("gdp_growth", value, trend))).toEqual({
      mark,
      reason: `growth.${mark}`,
    });
  }
});

test.each([
  ["inflation", "inflation"],
  ["inhabitants", "inhabitants"],
  ["median_age", "age"],
  ["gdp_per_capita", "gdpPerCapita"],
] as const)("%s is always neutral", (indicator, reason) => {
  for (const trend of ["up", "down", null] as const) {
    expect(indicateSeries(series(indicator, 5, trend))).toEqual({
      mark: "neutral",
      reason,
    });
  }
});

test("a series without values is not available", () => {
  expect(indicateSeries(series("inflation", null, null))).toEqual({
    mark: null,
    reason: "unavailable",
  });
});

test("an indicator without a rule is an error, never a guess", () => {
  expect(() => indicateSeries(series("cpi", 100, "up"))).toThrow("cpi");
});

test.each<["sun" | "precipitation" | "wind", number, Mark]>([
  ["sun", 1050, "favourable"],
  ["sun", 1049, "neutral"],
  ["sun", 951, "neutral"],
  ["sun", 950, "unfavourable"],
  ["precipitation", 900, "favourable"],
  ["precipitation", 901, "neutral"],
  ["precipitation", 1099, "neutral"],
  ["precipitation", 1100, "unfavourable"],
  ["wind", 900, "favourable"],
  ["wind", 901, "neutral"],
  ["wind", 1099, "neutral"],
  ["wind", 1100, "unfavourable"],
])("%s of %d next to an average of 1000 is %s", (kind, value, mark) => {
  const climate = { value, average: 1000, from: 2016, to: 2025 };
  expect(indicateClimate(kind, climate)).toEqual({
    mark,
    reason: `${kind}.${mark}`,
  });
});

test("a climate without a value has no mark", () => {
  expect(indicateClimate("sun", undefined)).toEqual({
    mark: null,
    reason: "unavailable",
  });
  expect(
    indicateClimate("wind", { value: null, average: 3, from: 2016, to: 2025 }),
  ).toEqual({ mark: null, reason: "noValue" });
});

const BAND = { from: 55, to: 59 };
test.each<[NoiseLevel, NoiseLevel, Mark | null, string]>([
  [BAND, BAND, "unfavourable", "noise"],
  [BAND, "unmapped", "unfavourable", "noise"],
  ["unavailable", BAND, "unfavourable", "noise"],
  ["unmapped", "unmapped", null, "unmapped"],
  ["unmapped", "unavailable", null, "unavailable"],
  ["unavailable", "unmapped", null, "unavailable"],
  ["unavailable", "unavailable", null, "unavailable"],
])("noise by day %j and by night %j", (day, night, mark, reason) => {
  expect(indicateNoise({ day, night })).toEqual({ mark, reason });
});
