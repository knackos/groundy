import { expect, test } from "vitest";
import { series } from "../../test/points";
import { linearTrend, movingAverage } from "./trend";

test("linearTrend returns the regression values at both ends", () => {
  // Least squares for y = 1, 2, 2, 3 at x = 0..3: slope 0.6, intercept 1.1.
  const { start, end } = linearTrend(series("2020-01-01", 1, [1, 2, 2, 3]));
  expect(start).toBeCloseTo(1.1, 10);
  expect(end).toBeCloseTo(2.9, 10);
});

test("linearTrend copes with one or no point", () => {
  expect(linearTrend(series("2020-01-01", 1, [7]))).toEqual({
    start: 7,
    end: 7,
  });
  expect(linearTrend([])).toEqual({ start: 0, end: 0 });
});

test("movingAverage averages the last values and starts with a full window", () => {
  const points = series("2020-01-01", 1, [1, 2, 6, 7]);
  points[3] = { period: "2020-04-01", value: 7, provisional: true };
  expect(movingAverage(points, 3)).toEqual([
    { period: "2020-03-01", value: 3, provisional: false },
    { period: "2020-04-01", value: 5, provisional: true },
  ]);
  expect(movingAverage([], 3)).toEqual([]);
});
