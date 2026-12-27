import type { Point } from "@/domain/types";

/** Consecutive points, `step` months apart, starting at `start`. */
export function series(start: string, step: number, values: number[]): Point[] {
  const [year = 0, month = 1] = start.split("-").map(Number);
  return values.map((value, index) => ({
    period: new Date(Date.UTC(year, month - 1 + index * step, 1))
      .toISOString()
      .slice(0, 10),
    value,
    provisional: false,
  }));
}

export const repeat = (value: number, count: number): number[] =>
  Array.from({ length: count }, () => value);
