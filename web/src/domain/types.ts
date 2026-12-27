export type Frequency = "month" | "quarter" | "year";

/** `period` is the first day of the month, quarter or year, e.g. "2026-04-01". Series are sorted by it. */
export type Point = { period: string; value: number; provisional: boolean };
