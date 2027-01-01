import type { Range } from "./chart-options";
import {
  indicateSeries,
  isNeverJudged,
  RATES,
  type JudgedSeries,
  type Mark,
} from "./indications";

/** What several figures say together. `mixed`: some speak for it and some against it, without a clear lead. */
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

/** Chosen by the owner. A mixed result weighs as much as a neutral one. */
export const MARK_WEIGHT = { favourable: 1.7, unfavourable: 1, undecided: 0.5 };
/** Chosen by the owner: how much a group counts for the overall indication, heaviest first. */
export const GROUP_WEIGHT = { location: 1.7, buy: 1.4, town: 1, economy: 0.7 };

export type GroupKey = keyof typeof GROUP_WEIGHT;
type Weighted = { result: Result | null; weight: number };

/** Compares the weights of both sides. Neutral and mixed ones only count against the unfavourable side. */
function weigh(all: Weighted[]): Result | null {
  // In hundredths, so that equal weights are equal in spite of binary fractions.
  const total = (factor: number, ...wanted: Result[]) =>
    all
      .filter(({ result }) => result && wanted.includes(result))
      .reduce((sum, { weight }) => sum + Math.round(weight * factor * 100), 0);
  const favourable = total(MARK_WEIGHT.favourable, "favourable");
  const unfavourable = total(MARK_WEIGHT.unfavourable, "unfavourable");
  const undecided = total(MARK_WEIGHT.undecided, "neutral", "mixed");
  if (favourable > unfavourable) return "favourable";
  if (unfavourable > favourable + undecided) return "unfavourable";
  const isMixed = all.some(({ result }) => result === "mixed");
  if (isMixed || (favourable > 0 && unfavourable > 0)) return "mixed";
  return undecided > 0 ? "neutral" : null;
}

/** Within a group, every figure counts the same. */
export const tally = (marks: (Result | null)[]): Result | null =>
  weigh(marks.map((result) => ({ result, weight: 1 })));

/** What the groups say together, each with its own weight. */
export const overallResult = (
  groups: { group: GroupKey; result: Result | null }[],
): Result | null =>
  weigh(
    groups.map(({ group, result }) => ({
      result,
      weight: GROUP_WEIGHT[group],
    })),
  );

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
    if ("series" in figure && isNeverJudged(figure.series.indicator)) continue;
    const isRate =
      "series" in figure && RATES.includes(figure.series.indicator);
    (isRate ? rates : others).push(mark);
  }
  return { result: tally([tally(rates), ...others]), missing };
}
