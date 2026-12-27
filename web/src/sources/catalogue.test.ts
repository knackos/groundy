import { describe, expect, test } from "vitest";
import { shareLower } from "@/domain/classify";
import type { Point } from "@/domain/types";
import { at } from "../../test/fixtures";
import { FIXTURE_FILES, fixtureBody } from "../../test/source-fixtures";
import { CATALOGUE, DERIVED } from "./catalogue";
import { SourceFormatError } from "./format";

const points = new Map<string, Point[]>(
  CATALOGUE.map((definition) => [
    definition.indicator,
    definition.parse(fixtureBody(definition.url)),
  ]),
);
const derived = (indicator: string) =>
  DERIVED.find((definition) => definition.indicator === indicator)?.compute(
    (key) => points.get(key) ?? [],
  ) ?? [];

test("covers the eight sourced indicators", () => {
  expect(CATALOGUE.map((d) => d.indicator).toSorted()).toEqual(
    Object.keys(FIXTURE_FILES).toSorted(),
  );
});

describe.each(CATALOGUE)("$indicator", (definition) => {
  test("the recorded answer lies within the plausible range", () => {
    const values = (points.get(definition.indicator) ?? []).map((p) => p.value);
    expect(values.length).toBeGreaterThan(30);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(definition.min);
    expect(Math.max(...values)).toBeLessThanOrEqual(definition.max);
  });

  test("an HTML answer with status 200 is a format error", () => {
    expect(() => definition.parse("<html></html>")).toThrow(SourceFormatError);
  });
});

test("the affordability index matches the accepted curve", () => {
  const index = derived("affordability_index");
  expect(index).toHaveLength(86);
  expect(at(index, "2015-01-01").value).toBeCloseTo(81.24, 1);
  expect(at(index, "2022-10-01").value).toBeCloseTo(121.46, 1);
  expect(at(index, "2026-04-01").value).toBeCloseTo(106.87, 1);
  expect(shareLower(index)).toBeCloseTo(58 / 85, 3);

  const byValue = index.toSorted((a, b) => a.value - b.value);
  expect(byValue[0]?.period).toBe("2015-01-01");
  expect(byValue.at(-1)?.period).toBe("2022-10-01");
});

test("inflation is the yearly change of the consumer price index", () => {
  // 125.9 in November 2026 against November 2025.
  const before = at(points.get("cpi") ?? [], "2025-11-01").value;
  expect(derived("inflation").at(-1)).toMatchObject({ period: "2026-11-01" });
  expect(derived("inflation").at(-1)?.value).toBeCloseTo(
    (125.9 / before - 1) * 100,
    6,
  );
});
