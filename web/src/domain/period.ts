import type { Frequency } from "./types";

export const MONTHS_PER_PERIOD: Record<Frequency, number> = {
  month: 1,
  quarter: 3,
  year: 12,
};

/** Months since year 0, so that periods can be compared by distance. */
export function monthNumber(period: string): number {
  return Number(period.slice(0, 4)) * 12 + Number(period.slice(5, 7)) - 1;
}

export function addMonths(period: string, months: number): string {
  const total = monthNumber(period) + months;
  const year = String(Math.floor(total / 12)).padStart(4, "0");
  const month = String((((total % 12) + 12) % 12) + 1).padStart(2, "0");
  return `${year}-${month}-01`;
}

export function quarterStart(period: string): string {
  return addMonths(period, -(monthNumber(period) % 3));
}
