import type { Point } from "@/domain/types";
import {
  monthStart,
  parseDecimal,
  SourceFormatError,
  toSeries,
} from "./format";

// The columns read here come before the free-text ones, so quoted commas do not matter.
const cells = (line: string) => line.split(",");

/** Daily series as CSV, reduced to the last available value of each month. */
export function parseEcbDailyCsv(text: string): Point[] {
  const [header = "", ...lines] = text.split(/\r?\n/);
  const columns = cells(header.replace(/^\uFEFF/, ""));
  const dayColumn = columns.indexOf("TIME_PERIOD");
  const valueColumn = columns.indexOf("OBS_VALUE");
  const statusColumn = columns.indexOf("OBS_STATUS");
  if (dayColumn < 0 || valueColumn < 0) {
    throw new SourceFormatError("TIME_PERIOD or OBS_VALUE column is missing");
  }

  const latest = new Map<string, { day: string; point: Point }>();
  for (const line of lines) {
    if (line === "") continue;
    const row = cells(line);
    const day = row[dayColumn] ?? "";
    const value = parseDecimal(row[valueColumn] ?? "");
    if (value === null) continue;

    const period = monthStart(day.slice(0, 7));
    const known = latest.get(period);
    if (known && known.day >= day) continue;
    const provisional = row[statusColumn] === "P";
    latest.set(period, { day, point: { period, value, provisional } });
  }
  return toSeries([...latest.values()].map(({ point }) => point));
}
