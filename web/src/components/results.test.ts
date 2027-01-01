import { expect, test } from "vitest";
import type { IndicatorKey } from "@/sources/catalogue";
import type { Mark } from "./indications";
import {
  groupResult,
  overallResult,
  tally,
  type Figure,
  type GroupKey,
  type Result,
} from "./results";

test.each<[(Result | null)[], Result | null]>([
  [["favourable", "unfavourable"], "favourable"],
  [["favourable", "unfavourable", "unfavourable"], "unfavourable"],
  [["favourable", "unfavourable", "unfavourable", "neutral"], "mixed"],
  [["favourable", "neutral", "neutral", "neutral", "neutral"], "favourable"],
  [["favourable", "mixed", null], "favourable"],
  [["unfavourable", "neutral"], "unfavourable"],
  [["unfavourable", "neutral", "neutral"], "neutral"],
  [["unfavourable", "mixed"], "unfavourable"],
  [["unfavourable", "mixed", "neutral"], "mixed"],
  [["neutral", null], "neutral"],
  [["mixed", "neutral"], "mixed"],
  [[null, null], null],
  [[], null],
])("%j gives %s", (marks, result) => {
  expect(tally(marks)).toBe(result);
});

test.each<[Partial<Record<GroupKey, Result | null>>, Result | null]>([
  // 1.4 against 0.7 × 1.7 = 1.19
  [{ buy: "unfavourable", economy: "favourable" }, "unfavourable"],
  // 1.4 against 1 × 1.7
  [{ buy: "unfavourable", town: "favourable" }, "favourable"],
  // 1.7 on both sides
  [{ location: "unfavourable", town: "favourable" }, "mixed"],
  // 0.7 against 1.7 × 0.5 = 0.85
  [{ economy: "unfavourable", location: "neutral" }, "neutral"],
  [{ economy: "unfavourable", location: "mixed" }, "mixed"],
  // 1.7 against (1.4 + 1 + 0.7) × 0.5 = 1.55
  [
    {
      location: "unfavourable",
      buy: "neutral",
      town: "neutral",
      economy: "neutral",
    },
    "unfavourable",
  ],
  [{ buy: "unfavourable", location: null }, "unfavourable"],
  [{ buy: null }, null],
])("the groups %j give %s", (results, expected) => {
  const groups = Object.entries(results).map(([group, result]) => ({
    group: group as GroupKey,
    result,
  }));
  expect(overallResult(groups)).toBe(expected);
});

const known = (name: string, mark: Mark | null): Figure => ({ name, mark });
const figure = (indicator: IndicatorKey, values: number[]): Figure => ({
  name: indicator,
  series: {
    indicator,
    flatThreshold: 0.1,
    points: values.map((value, i) => ({
      period: `2026-0${i + 1}-01`,
      value,
      provisional: false,
    })),
  },
});

test("three interest rates count as one figure", () => {
  const rates = [
    figure("mortgage_rate", [1, 2]),
    figure("deposit_rate", [1, 2]),
    figure("pfandbrief_yield", [1, 2]),
  ];
  expect(groupResult(rates, "10y").result).toBe("unfavourable");
  // Counted one by one, three unfavourable rates would outweigh it.
  expect(groupResult([...rates, known("a", "favourable")], "10y").result).toBe(
    "favourable",
  );
});

test("rates that disagree are weighed like other figures", () => {
  const rates = [
    figure("mortgage_rate", [1, 2]),
    figure("deposit_rate", [2, 1]),
  ];
  expect(groupResult(rates, "10y").result).toBe("favourable");
});

test("figures that are always neutral do not count", () => {
  const always = [
    figure("inflation", [1, 2]),
    figure("inhabitants", [1, 2]),
    figure("median_age", [1, 2]),
    figure("gdp_per_capita", [1, 2]),
  ];
  expect(groupResult([...always, known("a", "unfavourable")], "10y")).toEqual({
    result: "unfavourable",
    missing: [],
  });
  expect(groupResult(always, "10y")).toEqual({ result: null, missing: [] });
});

test("two figures that could have gone either way cancel an unfavourable one", () => {
  expect(
    groupResult(
      [
        figure("gdp_growth", [1, 1]),
        figure("affordability_index", [1, 1]),
        figure("unemployment_rate", [1, 2]),
      ],
      "10y",
    ).result,
  ).toBe("neutral");
});

test("what has no mark is named and does not count", () => {
  expect(
    groupResult(
      [
        known("Sonne", "favourable"),
        known("Wind", null),
        figure("deposit_rate", [2]),
      ],
      "10y",
    ),
  ).toEqual({ result: "favourable", missing: ["Wind", "deposit_rate"] });
});

test("a group without any figure has no result", () => {
  expect(groupResult([], "10y")).toEqual({ result: null, missing: [] });
});
