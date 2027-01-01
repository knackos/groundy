import { describe, expect, test } from "vitest";
import { facilitiesAround, type MapObject } from "@/domain/facilities";
import type { NoiseLevel } from "@/domain/noise";
import { addMonths } from "@/domain/period";
import type { IndicatorKey } from "@/sources/catalogue";
import {
  indicateClimate,
  indicateFacilities,
  indicateNoise,
  indicateSeries,
  type Mark,
} from "./indications";

/** One value per month, the last one in November 2026. */
function series(
  indicator: IndicatorKey,
  values: number[],
  flatThreshold = 0.1,
) {
  return {
    indicator,
    flatThreshold,
    points: values.map((value, i) => ({
      period: addMonths("2026-11-01", i + 1 - values.length),
      value,
      provisional: false,
    })),
  };
}

test.each<[number, Mark]>([
  [90, "favourable"],
  [96, "neutral"],
  [104, "neutral"],
  [111, "unfavourable"],
])("a burden of %d after 100 is %s", (value, mark) => {
  expect(
    indicateSeries(series("affordability_index", [100, value]), "all"),
  ).toEqual({ mark, reason: `burden.${mark}` });
});

test("a burden is compared with the average of the period only", () => {
  const burden = series("affordability_index", [
    ...Array<number>(24).fill(200),
    ...Array<number>(12).fill(100),
    100,
  ]);
  expect(indicateSeries(burden, "all").mark).toBe("favourable");
  expect(indicateSeries(burden, "1y").mark).toBe("neutral");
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
    [[5, 4], "favourable"],
    [[4, 5], "unfavourable"],
    [[5, 5.05], "neutral"],
  ] as const)("%j is %s", (values, mark) => {
    expect(indicateSeries(series(indicator, [...values]), "10y")).toEqual({
      mark,
      reason: `${reason}.${mark}`,
    });
  });

  test("has no mark with a single value", () => {
    expect(indicateSeries(series(indicator, [5]), "10y")).toEqual({
      mark: null,
      reason: "noTrend",
    });
  });
});

test("the mark follows the period", () => {
  // Falls for two years, then rises for one.
  const rate = series("mortgage_rate", [
    ...Array.from({ length: 24 }, (_, i) => 9 - i * 0.25),
    ...Array.from({ length: 13 }, (_, i) => 3 + i * 0.1),
  ]);
  expect(indicateSeries(rate, "1y").mark).toBe("unfavourable");
  expect(indicateSeries(rate, "5y").mark).toBe("favourable");
});

test("a trend that the latest value contradicts tips nothing", () => {
  // Fell for years and is now higher than ever, or the other way round.
  const high = series("company_insolvencies", [9, 8, 7, 6, 5, 4, 3, 2, 10], 0);
  const low = series("mortgage_rate", [1, 2, 3, 4, 5, 6, 7, 8, 1]);
  for (const contradicting of [high, low]) {
    expect(indicateSeries(contradicting, "all")).toEqual({
      mark: "neutral",
      reason: "unclear",
    });
  }
});

test("a value that never changes is neutral, even without a threshold", () => {
  expect(
    indicateSeries(series("company_insolvencies", [7, 7, 7], 0), "all").mark,
  ).toBe("neutral");
});

test.each<[number[], Mark]>([
  [[0, 1], "favourable"],
  [[0, 0.9], "neutral"],
  [[1, 1], "neutral"],
  [[1, 0.1], "neutral"],
  [[1, 0], "unfavourable"],
  // Growing, but by far less than usual.
  [[3, 3, 1], "unfavourable"],
])("growth of %j is %s next to its average", (values, mark) => {
  expect(indicateSeries(series("gdp_growth", values), "10y")).toEqual({
    mark,
    reason: `growth.${mark}`,
  });
});

test("growth is compared with the average of the period only", () => {
  const growth = series("gdp_growth", [
    ...Array<number>(24).fill(4),
    ...Array<number>(12).fill(1),
    1,
  ]);
  expect(indicateSeries(growth, "all").mark).toBe("unfavourable");
  expect(indicateSeries(growth, "1y").mark).toBe("neutral");
});

test.each([
  ["inflation", "inflation"],
  ["inhabitants", "inhabitants"],
  ["median_age", "age"],
  ["gdp_per_capita", "gdpPerCapita"],
] as const)("%s is always neutral", (indicator, reason) => {
  for (const values of [[1, 5], [5, 1], [5]]) {
    expect(indicateSeries(series(indicator, values), "10y")).toEqual({
      mark: "neutral",
      reason,
    });
  }
});

test("a series without values is not available", () => {
  expect(indicateSeries(series("inflation", []), "10y")).toEqual({
    mark: null,
    reason: "unavailable",
  });
});

test("an indicator without a rule is an error, never a guess", () => {
  expect(() => indicateSeries(series("cpi", [100, 101]), "10y")).toThrow("cpi");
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

test("several facilities are one unfavourable figure, none says nothing", () => {
  const at = { lat: 50, lon: 10 };
  const objects = (["railway", "fuel", "mall"] as const).map(
    (kind): MapObject => ({ kind, shape: { type: "point", at } }),
  );
  const around = (all: MapObject[]) =>
    indicateFacilities(facilitiesAround(at, all, { exact: false }));
  expect(around(objects)).toEqual({
    mark: "unfavourable",
    reason: "facility",
  });
  expect(around([])).toBeNull();
});
