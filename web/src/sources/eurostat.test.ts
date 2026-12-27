import { describe, expect, test } from "vitest";
import { at, fixture } from "../../test/fixtures";
import { parseEurostatJson } from "./eurostat";
import { SourceFormatError } from "./format";

const json = (name: string): unknown => JSON.parse(fixture(name));

/** Two units, three quarters; values are stored row by row. */
const small = (overrides: object = {}) => ({
  id: ["unit", "time"],
  size: [2, 3],
  dimension: {
    unit: { category: { index: { A: 0, B: 1 } } },
    time: { category: { index: { "2025-Q4": 0, "2026-Q1": 1, "2026-Q2": 2 } } },
  },
  value: { "0": 1, "1": 2, "2": 3, "3": 10, "5": 30 },
  status: { "5": "p" },
  ...overrides,
});

test("reads the selected unit of the recorded house price answer", () => {
  const points = parseEurostatJson(json("eurostat-hpi.json"), {
    unit: "I25_Q",
  });
  expect(points[0]?.period).toBe("2005-01-01");
  expect(at(points, "2022-04-01").value).toBe(109.6);
  expect(at(points, "2024-01-01").value).toBe(95.5);
  expect(points.at(-1)?.provisional).toBe(true);
});

test("reads the selected adjustment of the recorded GDP answer", () => {
  const points = parseEurostatJson(json("eurostat-gdp.json"), {
    s_adj: "SCA",
  });
  expect(at(points, "2026-07-01").value).toBe(1.1);
});

test("a missing or null position is a gap", () => {
  expect(parseEurostatJson(small(), { unit: "B" })).toEqual([
    { period: "2025-10-01", value: 10, provisional: false },
    { period: "2026-04-01", value: 30, provisional: true },
  ]);
  const withNull = small({ value: { "3": 10, "4": null } });
  expect(parseEurostatJson(withNull, { unit: "B" })).toHaveLength(1);
});

describe("rejects", () => {
  test.each([
    ["an answer without values", small({ value: undefined })],
    ["an error answer", { error: [{ status: 400, label: "bad request" }] }],
    ["an empty selection", small({ value: {} })],
    ["text instead of an object", "<html></html>"],
    ["a value that is not a number", small({ value: { "3": "10" } })],
    ["a size that does not match", small({ size: [2] })],
  ])("%s", (_, body) => {
    expect(() => parseEurostatJson(body, { unit: "B" })).toThrow(
      SourceFormatError,
    );
  });

  test("a dimension with several categories that is not selected", () => {
    expect(() => parseEurostatJson(small(), {})).toThrow(/unit/);
    expect(() => parseEurostatJson(small(), {})).toThrow(SourceFormatError);
  });

  test("an unknown category or dimension in the selection", () => {
    expect(() => parseEurostatJson(small(), { unit: "C" })).toThrow(
      SourceFormatError,
    );
    expect(() => parseEurostatJson(small(), { unit: "B", geo: "DE" })).toThrow(
      SourceFormatError,
    );
  });
});
