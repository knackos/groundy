import type { Point } from "./types";

/** Least-squares line over the positions of the points: its values at the first and last one. */
export function linearTrend(points: Point[]): { start: number; end: number } {
  const n = points.length;
  if (n === 0) return { start: 0, end: 0 };

  const meanX = (n - 1) / 2;
  const meanY = points.reduce((total, point) => total + point.value, 0) / n;
  let covariance = 0;
  let variance = 0;
  points.forEach((point, x) => {
    covariance += (x - meanX) * (point.value - meanY);
    variance += (x - meanX) ** 2;
  });
  const slope = variance === 0 ? 0 : covariance / variance;
  return { start: meanY - slope * meanX, end: meanY + slope * meanX };
}

/** Trailing average; the first point is the one with a full window behind it. */
export function movingAverage(points: Point[], window: number): Point[] {
  return points.slice(window - 1).map((point, i) => {
    const values = points.slice(i, i + window);
    return {
      period: point.period,
      value: values.reduce((total, p) => total + p.value, 0) / window,
      provisional: values.some((p) => p.provisional),
    };
  });
}
