import { describe, expect, test } from "vitest";
import { moveTile, parseTileLayout, toggleTile } from "./tile-layout";

const ALL = [
  "deposit_rate",
  "mortgage_rate",
  "pfandbrief_yield",
  "inflation",
  "house_price_index",
  "gdp_growth",
  "unemployment_rate",
  "inhabitants",
  "median_age",
  "company_insolvencies",
];
const DEFAULT = { order: ALL, hidden: [] };

describe("parseTileLayout", () => {
  test.each([
    ["nothing stored", null],
    ["broken JSON", "{"],
    ["another type", "42"],
    ["null", "null"],
    ["a list", "[]"],
    ["fields of the wrong type", '{"order":"mortgage_rate","hidden":{}}'],
  ])("%s gives the default", (_, raw) => {
    expect(parseTileLayout(raw)).toEqual(DEFAULT);
  });

  test("keeps a stored order and hidden tiles", () => {
    const stored = { order: ALL.toReversed(), hidden: ["inflation"] };
    expect(parseTileLayout(JSON.stringify(stored))).toEqual(stored);
  });

  test("drops unknown keys, other values and duplicates", () => {
    const { order, hidden } = parseTileLayout(
      JSON.stringify({
        order: ["gdp_growth", "cpi", 7, "gdp_growth", ...ALL],
        hidden: ["toString", "inflation", "inflation"],
      }),
    );
    expect(order).toEqual([
      "gdp_growth",
      ...ALL.filter((key) => key !== "gdp_growth"),
    ]);
    expect(hidden).toEqual(["inflation"]);
  });

  test("adds tiles that are missing from the stored order at the end", () => {
    const raw = JSON.stringify({ order: ["gdp_growth", "inflation"] });
    expect(parseTileLayout(raw)).toEqual({
      order: [
        "gdp_growth",
        "inflation",
        "deposit_rate",
        "mortgage_rate",
        "pfandbrief_yield",
        "house_price_index",
        ...ALL.slice(6),
      ],
      hidden: [],
    });
  });
});

test("moveTile swaps neighbours and stops at both ends", () => {
  const layout = parseTileLayout(null);
  expect(moveTile(layout, "mortgage_rate", -1).order.slice(0, 2)).toEqual([
    "mortgage_rate",
    "deposit_rate",
  ]);
  expect(moveTile(layout, "deposit_rate", -1)).toEqual(layout);
  expect(moveTile(layout, "company_insolvencies", 1)).toEqual(layout);
});

test("toggleTile hides a tile and shows it again", () => {
  const hidden = toggleTile(parseTileLayout(null), "inflation");
  expect(hidden).toEqual({ order: ALL, hidden: ["inflation"] });
  expect(toggleTile(hidden, "inflation")).toEqual(DEFAULT);
});
