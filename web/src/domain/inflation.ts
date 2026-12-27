import { addMonths } from "./period";
import type { Point } from "./types";

/** Change against the same period of the previous year, in percent. */
export function yearOverYear(points: Point[]): Point[] {
  const byPeriod = new Map(points.map((point) => [point.period, point]));
  return points.flatMap((point) => {
    const before = byPeriod.get(addMonths(point.period, -12));
    if (!before || before.value === 0) return [];
    return [
      {
        period: point.period,
        value: (point.value / before.value - 1) * 100,
        provisional: point.provisional || before.provisional,
      },
    ];
  });
}
