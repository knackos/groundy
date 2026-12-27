import { strFromU8 } from "fflate";
import type { Point } from "@/domain/types";
import { readSheet } from "./archive";
import {
  parseDecimal,
  SourceFormatError,
  toSeries,
  type RegionPoints,
} from "./format";
import { STATE_NAMES } from "./register";

/** The labour agency publishes two rates. This is the one that exists for every level. */
const RATE = "bezogen auf alle zivilen Erwerbspersonen";
const INTERFACE =
  "https://statistik-dr.arbeitsagentur.de/bifrontend/bids-api/ct/v1/tableFetch/csv";
const MONTHS = [
  "Januar",
  "Februar",
  "März",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Dezember",
];

/** Monthly rates of Germany and the states. */
export function parseStateRates(body: Uint8Array): RegionPoints[] {
  const rows = readSheet(body, "1.1");
  const names = rows.find((row) => row.get("A") === "Berichtsmonat");
  const headings = names && rows[rows.indexOf(names) + 1];
  if (!headings) throw new SourceFormatError("the header row is missing");

  // A region's name stands above the first of its columns only.
  let name = "";
  const columns = new Map<string, string>();
  for (const [column, heading] of headings) {
    name = names.get(column)?.trim() ?? name;
    if (unwrap(heading) === unwrap(`Arbeitslosenquote ${RATE}`)) {
      columns.set(name, column);
    }
  }
  return Object.entries({ Deutschland: "DE", ...STATE_NAMES }).map(
    ([wanted, region]) => {
      const column = columns.get(wanted);
      if (!column) throw new SourceFormatError(`no rates for ${wanted}`);
      return {
        region,
        points: toSeries(
          rows.flatMap((row) =>
            point(monthPeriod(row.get("A") ?? ""), row.get(column)),
          ),
        ),
      };
    },
  );
}

/** Headings are hyphenated and broken by hand, so only their letters can be compared. */
const unwrap = (text: string) => text.replace(/[-\s]/g, "").toLowerCase();

/** Monthly rates of all districts, in a file that is renewed once a year. */
export function parseDistrictRates(
  body: Uint8Array,
): (RegionPoints & { name: string })[] {
  const rows = readSheet(body, "Monatszahlen");
  const header = rows.find((row) => /^\d{5}$/.test(row.get("B") ?? ""));
  if (!header) throw new SourceFormatError("the header row is missing");
  if (!rows.some((row) => unwrap(row.get("A") ?? "").includes(unwrap(RATE)))) {
    throw new SourceFormatError("the file contains another rate");
  }
  const months = [...header].map(
    ([column, day]) => [column, excelMonth(Number(day))] as const,
  );

  const series = rows.flatMap((row) => {
    const [, region, name] = /^(\d{5}) (.+)$/.exec(row.get("A") ?? "") ?? [];
    if (!region || !name) return [];
    const points = months.flatMap(([column, period]) =>
      point(period, row.get(column)),
    );
    return points.length > 0
      ? [{ region, name: name.trim(), points: toSeries(points) }]
      : [];
  });
  if (series.length === 0) throw new SourceFormatError("no districts found");
  return series;
}

/** Address for the latest rates of one district, which goes by its official name. */
export const currentRateUrl = (districtName: string) =>
  `${INTERFACE}/EckwerteTabelleALOKr?Kreis=${encodeURIComponent(districtName)}`;

/** The latest month, the one before and the same month of the previous year. */
export function parseCurrentRate(body: Uint8Array): Point[] {
  const lines = strFromU8(body)
    .split(/\r?\n/)
    .map((line) => line.split(";"));
  const header = lines.find(([first]) => first === "Ausgewählte Merkmale");
  const rates = lines.find(
    ([first]) => first === `Arbeitslosenquote (${RATE})`,
  );
  if (!header || !rates) throw new SourceFormatError("no rate found");
  return toSeries(
    [1, 2, 3].flatMap((i) =>
      point(monthPeriod(header[i] ?? ""), rates[i]?.replace(",", ".")),
    ),
  );
}

/** No point for a gap, which the agency marks with "x", "." or "...". */
function point(period: string | null, text: string | undefined): Point[] {
  const value = parseDecimal(text?.trim() ?? "");
  if (!period || value === null) return [];
  // Spreadsheets store 16.1 as 16.100000000000001.
  return [{ period, value: Number(value.toPrecision(12)), provisional: false }];
}

function monthPeriod(text: string): string | null {
  const [, name = "", year] = /^(\S+) (\d{4})$/.exec(text.trim()) ?? [];
  const month = MONTHS.indexOf(name) + 1;
  return year && month > 0
    ? `${year}-${String(month).padStart(2, "0")}-01`
    : null;
}

/** Spreadsheets count days from 30 December 1899. */
const excelMonth = (day: number) =>
  `${new Date(Date.UTC(1899, 11, 30 + day)).toISOString().slice(0, 7)}-01`;
