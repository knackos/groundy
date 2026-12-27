import { monthNumber } from "./period";
import type { Point } from "./types";

/** Least-squares line over the months of the points: its values at the first and last one. */
export function linearTrend(points: Point[]): { start: number; end: number } {
  const n = points.length;
  if (n === 0) return { start: 0, end: 0 };

  const months = points.map((point) => monthNumber(point.period));
  const meanX = months.reduce((total, x) => total + x, 0) / n;
  const meanY = points.reduce((total, point) => total + point.value, 0) / n;
  let covariance = 0;
  let variance = 0;
  points.forEach((point, i) => {
    const x = months[i] ?? 0;
    covariance += (x - meanX) * (point.value - meanY);
    variance += (x - meanX) ** 2;
  });
  const slope = variance === 0 ? 0 : covariance / variance;
  const at = (x = 0) => meanY + slope * (x - meanX);
  return { start: at(months[0]), end: at(months.at(-1)) };
}

/** Usual distance between two values: the smallest one, because values can be missing. */
export function monthsBetween(points: Point[]): number {
  const distances = points
    .slice(1)
    .map(
      (point, i) =>
        monthNumber(point.period) - monthNumber(points[i]?.period ?? ""),
    );
  return distances.length === 0 ? 12 : Math.min(...distances);
}

/** Trailing average, only where the values of the whole window follow each other without a gap. */
export function movingAverage(points: Point[], window: number): Point[] {
  const span = (window - 1) * monthsBetween(points);
  return points.slice(window - 1).flatMap((point, i) => {
    const values = points.slice(i, i + window);
    const start = monthNumber(values[0]?.period ?? point.period);
    if (monthNumber(point.period) - start > span) return [];
    return {
      period: point.period,
      value: values.reduce((total, p) => total + p.value, 0) / window,
      provisional: values.some((p) => p.provisional),
    };
  });
}
