import { expect, test } from "vitest";
import { assignAxes, parseComparison, toggleComparison } from "./comparison";

const DEFAULT = ["house_price_index", "mortgage_rate"];

test("prices and mortgage rate are compared unless something else was stored", () => {
  for (const raw of [null, "{", "7", '{"a":1}']) {
    expect(parseComparison(raw)).toEqual(DEFAULT);
  }
});

test("a stored selection keeps known indicators only, in a fixed order", () => {
  expect(
    parseComparison('["inflation","x",3,"house_price_index","inflation"]'),
  ).toEqual(["house_price_index", "inflation"]);
  expect(parseComparison("[]")).toEqual([]);
});

test("toggling adds or removes one indicator", () => {
  expect(toggleComparison(["mortgage_rate"], "house_price_index")).toEqual(
    DEFAULT,
  );
  expect(toggleComparison(["mortgage_rate"], "mortgage_rate")).toEqual([]);
});

test("percentages move to the right axis only next to an index", () => {
  const price = { unit: "index" };
  const rate = { unit: "percent" };
  expect(assignAxes([price, rate, rate])).toEqual(["left", "right", "right"]);
  expect(assignAxes([rate, rate])).toEqual(["left", "left"]);
  expect(assignAxes([price])).toEqual(["left"]);
});
