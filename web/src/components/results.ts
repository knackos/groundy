import type { Range } from "./chart-options";
import {
  indicateSeries,
  RATES,
  type JudgedSeries,
  type Mark,
} from "./indications";

/** What several figures say together. `mixed`: as much speaks for it as against it. */
export type Result = Mark | "mixed";

/** Something that counts in a group: a series is judged by the chosen range, the rest is fixed. */
export type Figure =
  { name: string; mark: Mark | null } | { name: string; series: JudgedSeries };

export type GroupResult = {
  /** `null` if there is nothing to go by. */
  result: Result | null;
  /** Figures that do not count, because nothing can be said about them. */
  missing: string[];
};

/** Whatever there is more of. Neutral and mixed ones tip nothing. */
export function tally(marks: (Result | null)[]): Result | null {
  const count = (wanted: Result) =>
    marks.filter((mark) => mark === wanted).length;
  const difference = count("favourable") - count("unfavourable");
  if (difference > 0) return "favourable";
  if (difference < 0) return "unfavourable";
  if (count("favourable") + count("mixed") > 0) return "mixed";
  return count("neutral") > 0 ? "neutral" : null;
}

export function groupResult(figures: Figure[], range: Range): GroupResult {
  const rates: (Mark | null)[] = [];
  const others: (Mark | null)[] = [];
  const missing: string[] = [];
  for (const figure of figures) {
    const mark =
      "series" in figure
        ? indicateSeries(figure.series, range).mark
        : figure.mark;
    if (mark === null) missing.push(figure.name);
    const isRate =
      "series" in figure && RATES.includes(figure.series.indicator);
    (isRate ? rates : others).push(mark);
  }
  return { result: tally([tally(rates), ...others]), missing };
}
