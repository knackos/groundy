import { expect, test } from "vitest";
import { repeat, series } from "../../test/points";
import { yearOverYear } from "./inflation";

test("compares each month with the same month a year earlier", () => {
  const points = series("2024-01-01", 1, [...repeat(100, 12), 102, 99]);
  const result = yearOverYear(points);
  expect(result.map((p) => p.period)).toEqual(["2025-01-01", "2025-02-01"]);
  expect(result[0]?.value).toBeCloseTo(2, 10);
  expect(result[1]?.value).toBeCloseTo(-1, 10);
});

test("a missing month leaves gaps instead of shifting the comparison", () => {
  const points = series("2024-01-01", 1, repeat(100, 14)).filter(
    (p) => p.period !== "2024-01-01",
  );
  expect(yearOverYear(points).map((p) => p.period)).toEqual(["2025-02-01"]);
});

test("is provisional when either month is provisional", () => {
  const points = series("2024-01-01", 1, repeat(100, 14)).map((p) => ({
    ...p,
    provisional: p.period === "2024-01-01",
  }));
  expect(yearOverYear(points).map((p) => p.provisional)).toEqual([true, false]);
});

test("an empty series stays empty", () => {
  expect(yearOverYear([])).toEqual([]);
});
