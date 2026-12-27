import { addMonths, monthNumber, MONTHS_PER_PERIOD } from "./period";
import { linearTrend } from "./trend";
import type { Frequency, Point } from "./types";

const HISTORY_MONTHS = 120;
const MIN_COVERAGE_MONTHS = 60;
const TREND_MONTHS: Record<Frequency, number> = {
  month: 12,
  quarter: 12,
  year: 60,
};

export type Classification = {
  shareLower: number;
  trend: "up" | "down" | "flat";
};

/** Share of the other values that are lower than the last one. */
export function shareLower(points: Point[]): number {
  const last = points.at(-1);
  if (!last || points.length < 2) return 0;
  const lower = points.filter((point) => point.value < last.value).length;
  return lower / (points.length - 1);
}

/** Where the points lead, judged by a straight line through them. */
export function directionOf(
  points: Point[],
  flatThreshold: number,
): Classification["trend"] {
  const { start, end } = linearTrend(points);
  const change = end - start;
  if (change === 0 || Math.abs(change) < flatThreshold) return "flat";
  return change > 0 ? "up" : "down";
}

/** Position within the last ten years and recent direction, or `null` with under five years of data. */
export function classify(
  points: Point[],
  frequency: Frequency,
  flatThreshold: number,
): Classification | null {
  const last = points.at(-1);
  if (!last) return null;
  const recent = (months: number) => {
    const before = addMonths(last.period, -months);
    return points.filter((point) => point.period > before);
  };

  const history = recent(HISTORY_MONTHS);
  const first = history[0] ?? last;
  const coverage =
    monthNumber(last.period) -
    monthNumber(first.period) +
    MONTHS_PER_PERIOD[frequency];
  if (coverage < MIN_COVERAGE_MONTHS) return null;

  const trend = directionOf(recent(TREND_MONTHS[frequency]), flatThreshold);
  return { shareLower: shareLower(history), trend };
}
