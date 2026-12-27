import { expect, test } from "vitest";
import type { Mark } from "./indications";
import { groupResult, tally, type Figure, type Result } from "./results";

test.each<[(Result | null)[], Result | null]>([
  [["favourable", "favourable", "unfavourable"], "favourable"],
  [["favourable", "unfavourable", "unfavourable"], "unfavourable"],
  [["favourable", "unfavourable"], "mixed"],
  [["favourable", "neutral", "neutral", "mixed", null], "favourable"],
  [["neutral", null], "neutral"],
  [["mixed", "neutral"], "mixed"],
  [[null, null], null],
  [[], null],
])("%j gives %s", (marks, result) => {
  expect(tally(marks)).toBe(result);
});

const known = (name: string, mark: Mark | null): Figure => ({ name, mark });
const figure = (
  indicator: "mortgage_rate" | "deposit_rate" | "pfandbrief_yield",
  values: number[],
): Figure => ({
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
  expect(groupResult([...rates, known("a", "favourable")], "10y").result).toBe(
    "mixed",
  );
  expect(
    groupResult(
      [...rates, known("a", "favourable"), known("b", "favourable")],
      "10y",
    ).result,
  ).toBe("favourable");
});

test("rates that disagree tip nothing", () => {
  const rates = [
    figure("mortgage_rate", [1, 2]),
    figure("deposit_rate", [2, 1]),
  ];
  expect(groupResult([...rates, known("a", "favourable")], "10y").result).toBe(
    "favourable",
  );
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
