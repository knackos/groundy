import { strFromU8 } from "fflate";
import type { Point } from "@/domain/types";
import { readSheet, unzip } from "./archive";
import { SourceFormatError, toSeries, type RegionPoints } from "./format";

export type RegisterRegion = {
  /** 2 digits for a state, 5 for a district, 8 for a municipality. */
  key: string;
  level: "state" | "district" | "municipality";
  name: string;
  parentKey: string;
  postalCode: string | null;
  inhabitants: number | null;
};

export type PostalCode = { postalCode: string; regionKey: string };

/** NUTS 1 codes, which Eurostat uses for the states. */
export const STATE_NUTS: Record<string, string> = {
  "01": "DEF",
  "02": "DE6",
  "03": "DE9",
  "04": "DE5",
  "05": "DEA",
  "06": "DE7",
  "07": "DEB",
  "08": "DE1",
  "09": "DE2",
  "10": "DEC",
  "11": "DE3",
  "12": "DE4",
  "13": "DE8",
  "14": "DED",
  "15": "DEE",
  "16": "DEG",
};

/** Names as the labour agency and GENESIS write them. */
export const STATE_NAMES: Record<string, string> = {
  "Schleswig-Holstein": "01",
  Hamburg: "02",
  Niedersachsen: "03",
  Bremen: "04",
  "Nordrhein-Westfalen": "05",
  Hessen: "06",
  "Rheinland-Pfalz": "07",
  "Baden-Württemberg": "08",
  Bayern: "09",
  Saarland: "10",
  Berlin: "11",
  Brandenburg: "12",
  "Mecklenburg-Vorpommern": "13",
  Sachsen: "14",
  "Sachsen-Anhalt": "15",
  Thüringen: "16",
};

/** Record types of the register. The others are levels that Groundy does not use. */
const LEVELS: Record<
  string,
  { level: RegisterRegion["level"]; digits: number; parentDigits: number }
> = {
  "10": { level: "state", digits: 2, parentDigits: 0 },
  "40": { level: "district", digits: 5, parentDigits: 2 },
  "60": { level: "municipality", digits: 8, parentDigits: 5 },
};

const CITY_STATES = new Set(["02000", "11000"]);

/** Reads the register of municipalities GV100AD: a ZIP with a text file of fixed-width columns. */
export function parseRegister(body: Uint8Array): {
  asOf: string;
  regions: RegisterRegion[];
} {
  const file = [...unzip(body)].find(([name]) =>
    /^GV100AD.*\.(txt|asc)$/i.test(name),
  );
  if (!file) throw new SourceFormatError("the register file is missing");

  let asOf = "";
  const regions = decode(file[1])
    .split(/\r?\n/)
    .flatMap((line): RegisterRegion[] => {
      const type = LEVELS[line.slice(0, 2)];
      if (!type) return [];
      asOf = line.slice(2, 10).replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");
      const key = line.slice(10, 10 + type.digits);
      const region = {
        key,
        level: type.level,
        name: line.slice(22, 72).trim(),
        parentKey: key.slice(0, type.parentDigits) || "DE",
        postalCode: null,
        inhabitants: null,
      };
      if (!/^\d+$/.test(key) || !region.name) throw unreadable(line);
      if (type.level !== "municipality") return [region];

      const inhabitants = line.slice(139, 150);
      const postalCode = line.slice(165, 170);
      if (!/^\d{11}$/.test(inhabitants)) throw unreadable(line);
      // Border and coastal waters are listed like municipalities, but in no district. Berlin and
      // Hamburg are districts of their own.
      if (
        region.parentKey.endsWith("000") &&
        !CITY_STATES.has(region.parentKey)
      )
        return [];
      return [
        {
          ...region,
          inhabitants: Number(inhabitants),
          postalCode: /^\d{5}$/.test(postalCode) ? postalCode : null,
        },
      ];
    });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) {
    throw new SourceFormatError("the register has no date");
  }
  return { asOf, regions };
}

/** Editions up to 2018 are in Latin-1, later ones in UTF-8. */
function decode(file: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(file);
  } catch {
    return strFromU8(file, true);
  }
}

const unreadable = (line: string) =>
  new SourceFormatError(`unreadable line in the register: "${line}"`);

/** District key -> NUTS 3 code, from the list of districts of Destatis. */
export function parseNutsCodes(body: Uint8Array): Map<string, string> {
  const rows = readSheet(body, "Kreisfreie Städte u. Landkreise");
  const column = rows
    .flatMap((row) => [...row])
    .find(([, text]) => text.trim() === "NUTS3")?.[0];
  if (!column) throw new SourceFormatError("the column NUTS3 is missing");

  const codes = new Map(
    rows.flatMap((row) => {
      const key = row.get("A") ?? "";
      const code = row.get(column)?.trim() ?? "";
      return /^\d{5}$/.test(key) && /^DE[0-9A-Z]{3}$/.test(code)
        ? [[key, code] as const]
        : [];
    }),
  );
  if (codes.size === 0) throw new SourceFormatError("no NUTS codes found");
  return codes;
}

/** Postcodes and their municipalities, from the list of all streets of OpenPLZ. */
export function parsePostalCodes(body: Uint8Array): PostalCode[] {
  const [header = "", ...lines] = strFromU8(body)
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/);
  const columns = csvFields(header);
  const postalCodeAt = columns.indexOf("PostalCode");
  const regionKeyAt = columns.indexOf("RegionalKey");
  if (postalCodeAt < 0 || regionKeyAt < 0) {
    throw new SourceFormatError("the columns of the street list have changed");
  }

  const pairs = new Map<string, PostalCode>();
  for (const line of lines) {
    if (!line) continue;
    const fields = csvFields(line);
    const postalCode = fields[postalCodeAt] ?? "";
    const regionKey = fields[regionKeyAt] ?? "";
    if (!/^\d{5}$/.test(postalCode) || !/^\d{8}$/.test(regionKey)) continue;
    pairs.set(`${postalCode} ${regionKey}`, { postalCode, regionKey });
  }
  if (pairs.size === 0) throw new SourceFormatError("no postcodes found");
  return [...pairs.values()];
}

const csvFields = (line: string) =>
  Array.from(
    line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g),
    ([, quoted, plain]) => quoted?.replaceAll('""', '"') ?? plain ?? "",
  );

/** Districts that merged after the first edition: Eisenach became part of the Wartburgkreis in 2021. */
const MERGED_DISTRICTS: Record<string, string> = { "16056": "16063" };

/** No state changes this much within a year. Even the census of 2022 stayed below. */
const MAX_STATE_CHANGE = 0.05;

/** The sums are only right if no edition lacks a part of its municipalities. */
function checkStates(years: { period: string; totals: Map<string, number> }[]) {
  years.slice(1).forEach(({ period, totals }, i) => {
    const before = years[i]?.totals ?? new Map<string, number>();
    const states = [...before.keys(), ...totals.keys()].filter(
      (key) => key.length === 2 && key !== "DE",
    );
    for (const state of states) {
      const [old, current] = [before.get(state) ?? 0, totals.get(state) ?? 0];
      if (Math.abs(current - old) > old * MAX_STATE_CHANGE) {
        throw new SourceFormatError(
          `inhabitants of state ${state} change from ${old} to ${current} in ${period}`,
        );
      }
    }
  });
}

/**
 * Inhabitants at the end of each year for every municipality of the latest edition. Districts,
 * states and Germany are the sums of their municipalities at the time.
 */
export function parseInhabitants(editions: Uint8Array[]): RegionPoints[] {
  const years = editions
    .map((body) => {
      const { asOf, regions } = parseRegister(body);
      const totals = new Map<string, number>();
      for (const { key, parentKey, inhabitants } of regions) {
        if (inhabitants === null) continue;
        const district = MERGED_DISTRICTS[parentKey] ?? parentKey;
        for (const region of [key, district, key.slice(0, 2), "DE"]) {
          totals.set(region, (totals.get(region) ?? 0) + inhabitants);
        }
      }
      return { period: `${asOf.slice(0, 4)}-01-01`, totals };
    })
    .toSorted((a, b) => (a.period < b.period ? -1 : 1));
  checkStates(years);

  return [...(years.at(-1)?.totals.keys() ?? [])].map((region) => ({
    region,
    points: toSeries(
      years.flatMap(({ period, totals }): Point[] => {
        const value = totals.get(region);
        return value === undefined
          ? []
          : [{ period, value, provisional: false }];
      }),
    ),
  }));
}
