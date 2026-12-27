import { describe, expect, test } from "vitest";
import { repeat, series } from "../../test/points";
import {
  annuityFactor,
  applyScenario,
  buildAffordabilityIndex,
  cheapPeriods,
  quarterlyRate,
} from "./affordability";

describe("annuityFactor", () => {
  test("matches the hand-calculated monthly instalments for 400,000 EUR", () => {
    expect(400_000 * annuityFactor(1.2)).toBeCloseTo(1324, 0);
    expect(400_000 * annuityFactor(3.8)).toBeCloseTo(1864, 0);
  });

  test("is a plain division by 360 months at or below zero interest", () => {
    expect(annuityFactor(0)).toBeCloseTo(1 / 360, 10);
    expect(annuityFactor(-0.5)).toBeCloseTo(1 / 360, 10);
  });

  test("stays finite for rates that are zero except for rounding noise", () => {
    expect(annuityFactor(1e-16)).toBeCloseTo(1 / 360, 10);
  });
});

describe("applyScenario", () => {
  test("combines a rate and a price change", () => {
    expect(
      applyScenario({
        index: 106.87,
        ratePercent: 11.72 / 3,
        rateDelta: 1,
        priceDeltaPercent: -5,
      }),
    ).toBeCloseTo(114.23, 1);
  });

  test("limits the rate to zero", () => {
    expect(
      applyScenario({
        index: 100,
        ratePercent: 1,
        rateDelta: -3,
        priceDeltaPercent: 0,
      }),
    ).toBeCloseTo((100 * (1 / 360)) / annuityFactor(1), 6);
  });
});

describe("buildAffordabilityIndex", () => {
  // Income before 2020 is needed for the four-quarter sum of the first point.
  const complete = () => ({
    housePrices: series("2020-01-01", 3, [100, 100, 100, 100, 200]),
    mortgageRates: series("2020-01-01", 1, repeat(0, 15)),
    income: series("2019-04-01", 3, repeat(500, 8)),
    population: series("2020-01-01", 3, repeat(80, 5)),
  });

  test("is normalised to an average of 100", () => {
    const index = buildAffordabilityIndex(complete());
    // Raw values are proportional to 1, 1, 1, 1, 2, so their mean is 1.2.
    const expected = [83.3333, 83.3333, 83.3333, 83.3333, 166.6667];
    expect(index.map((point) => point.period)).toEqual([
      "2020-01-01",
      "2020-04-01",
      "2020-07-01",
      "2020-10-01",
      "2021-01-01",
    ]);
    index.forEach((point, i) => {
      expect(point.value).toBeCloseTo(expected[i] ?? NaN, 3);
      expect(point.provisional).toBe(false);
    });
  });

  test("higher income per person lowers the burden", () => {
    const input = complete();
    input.housePrices = series("2020-01-01", 3, repeat(100, 5));
    input.population = series("2020-01-01", 3, [80, 80, 80, 80, 40]);
    const index = buildAffordabilityIndex(input);
    expect((index[0]?.value ?? 0) / (index[4]?.value ?? 1)).toBeCloseTo(2, 6);
  });

  test("a quarter with only two monthly rates has no point", () => {
    const input = complete();
    input.mortgageRates = input.mortgageRates.slice(0, -1);
    expect(buildAffordabilityIndex(input).at(-1)?.period).toBe("2020-10-01");
  });

  test("a gap in the income drops the four quarters that need it", () => {
    const input = complete();
    input.income = input.income.filter((p) => p.period !== "2020-01-01");
    expect(buildAffordabilityIndex(input).map((p) => p.period)).toEqual([
      "2021-01-01",
    ]);
  });

  test.each(["housePrices", "mortgageRates", "income", "population"] as const)(
    "a provisional value in %s makes the point provisional",
    (key) => {
      const input = complete();
      input[key] = input[key].map((point, i, all) =>
        i === all.length - 1 ? { ...point, provisional: true } : point,
      );
      expect(
        buildAffordabilityIndex(input).map((point) => point.provisional),
      ).toEqual([false, false, false, false, true]);
    },
  );

  test("empty input gives an empty index", () => {
    expect(
      buildAffordabilityIndex({
        housePrices: [],
        mortgageRates: [],
        income: [],
        population: [],
      }),
    ).toEqual([]);
  });
});

test("cheapPeriods returns the lowest fifth, rounded down", () => {
  const index = series("2020-01-01", 3, [5, 9, 1, 8, 7, 2, 6, 4, 3, 10, 11]);
  expect(cheapPeriods(index)).toEqual(new Set(["2020-07-01", "2021-04-01"]));
  expect(cheapPeriods([])).toEqual(new Set());
});

test("quarterlyRate averages the three months and needs all of them", () => {
  const rates = series("2026-04-01", 1, [3.8, 3.9, 4.0, 4.1]);
  expect(quarterlyRate(rates, "2026-04-01")).toBeCloseTo(3.9, 10);
  expect(quarterlyRate(rates, "2026-07-01")).toBeNull();
});
