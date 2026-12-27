import { strFromU8 } from "fflate";
import type { Point } from "@/domain/types";
import {
  parseDecimal,
  SourceFormatError,
  toSeries,
  type RegionPoints,
} from "./format";
import { STATE_NAMES } from "./register";

const COMPANIES = "Insolvenzverfahren (Unternehmen)";

/** Company insolvencies per year from the GENESIS table 52411-0160. Germany is the sum of the states. */
export function parseInsolvencies(body: Uint8Array): RegionPoints[] {
  const rows = strFromU8(body, true) // Latin-1
    .split(/\r?\n/)
    .map((line) => line.split(";"));
  const at = rows.findIndex((row) => row.includes(COMPANIES));
  const names = rows[at - 1] ?? [];
  const headings = rows[at] ?? [];

  const states = Object.entries(STATE_NAMES).map(([name, region]) => {
    const column = headings.findIndex(
      (heading, i) => heading === COMPANIES && names[i] === name,
    );
    if (column < 0) throw new SourceFormatError(`no column for ${name}`);
    const points = rows.flatMap((row): Point[] => {
      const value = parseDecimal(row[column] ?? "");
      return /^\d{4}$/.test(row[0] ?? "") && value !== null
        ? [{ period: `${row[0]}-01-01`, value, provisional: false }]
        : [];
    });
    return { region, points: toSeries(points) };
  });

  const all = Map.groupBy(
    states.flatMap((state) => state.points),
    (point) => point.period,
  );
  const country = [...all]
    .filter(([, points]) => points.length === states.length)
    .map(([period, points]) => ({
      period,
      value: points.reduce((sum, point) => sum + point.value, 0),
      provisional: false,
    }));
  return [{ region: "DE", points: toSeries(country) }, ...states];
}
