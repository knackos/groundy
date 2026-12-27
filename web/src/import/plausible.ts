import type { Point } from "@/domain/types";

/** Rejects a series with a value outside the range or a period that has not begun yet. */
export function checkPlausible(
  points: Point[],
  { min, max }: { min: number; max: number },
  now: Date,
) {
  const today = now.toISOString().slice(0, 10);
  for (const { period, value } of points) {
    if (value < min || value > max) {
      throw new Error(`implausible value ${value} for ${period}`);
    }
    if (period > today) throw new Error(`period ${period} is in the future`);
  }
}
