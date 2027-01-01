import { describe, expect, test } from "vitest";
import { repeat, series } from "../../test/points";
import { classify, shareLower } from "./classify";

describe("shareLower", () => {
  test("counts the other values that are lower than the last one", () => {
    expect(shareLower(series("2020-01-01", 1, [1, 2, 3, 2]))).toBeCloseTo(
      1 / 3,
      10,
    );
  });

  test("is 0 when there is nothing to compare with", () => {
    expect(shareLower([])).toBe(0);
    expect(shareLower(series("2020-01-01", 1, [4]))).toBe(0);
  });
});

describe("classify", () => {
  test("needs five years of data", () => {
    expect(classify([], "month", 0.1)).toBeNull();
    expect(
      classify(series("2020-01-01", 1, repeat(1, 48)), "month", 0.1),
    ).toBeNull();
    expect(
      classify(series("2020-01-01", 3, repeat(1, 19)), "quarter", 0.1),
    ).toBeNull();
    expect(
      classify(series("2020-01-01", 3, repeat(1, 20)), "quarter", 0.1),
    ).not.toBeNull();
    expect(
      classify(series("2020-01-01", 12, repeat(1, 5)), "year", 0.1),
    ).not.toBeNull();
  });

  test("ignores values older than ten years", () => {
    // 40 quarters in the window: 39 others, 13 of them lower than the last.
    const old = repeat(0, 20);
    const recent = [...repeat(1, 13), ...repeat(9, 26), 5];
    const result = classify(
      series("2000-01-01", 3, [...old, ...recent]),
      "quarter",
      0.1,
    );
    expect(result?.shareLower).toBeCloseTo(13 / 39, 10);
  });

  test.each([
    ["month", 1, 60, 12],
    ["quarter", 3, 20, 4],
    ["year", 12, 5, 5],
  ] as const)(
    "%s: the trend is the regression change over the recent window",
    (frequency, step, count, window) => {
      const rising = (change: number) =>
        series("2010-01-01", step, [
          ...repeat(0, count - window),
          ...Array.from(
            { length: window },
            (_, i) => (i * change) / (window - 1),
          ),
        ]);
      expect(classify(rising(0.99), frequency, 1)?.trend).toBe("flat");
      expect(classify(rising(1.01), frequency, 1)?.trend).toBe("up");
      expect(classify(rising(-1.01), frequency, 1)?.trend).toBe("down");
    },
  );
});

test("values that never change have no direction, even without a threshold", () => {
  const constant = series("2020-01-01", 12, repeat(7, 6));
  expect(classify(constant, "year", 0)?.trend).toBe("flat");
});
