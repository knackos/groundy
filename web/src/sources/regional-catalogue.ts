import type { Frequency, Point } from "@/domain/types";
import type { RegionalIndicator, SourceKey } from "./catalogue";
import { parseEurostatRegions } from "./eurostat";
import { parseJsonBody, type RegionPoints } from "./format";
import { parseInsolvencies } from "./insolvencies";
import {
  currentRateUrl,
  parseCurrentRate,
  parseDistrictRates,
  parseStateRates,
} from "./labour";
import { parseInhabitants, STATE_NUTS } from "./register";

/** One download, or several that belong together, with the values of many regions. */
export type RegionalDefinition = {
  id: string;
  indicator: RegionalIndicator;
  source: SourceKey;
  urls: string[];
  levels: ("country" | "state" | "district" | "municipality")[];
  /** Which code the source uses for regions: the official key or the NUTS code. */
  regionCode: "official" | "nuts";
  frequency: Frequency;
  /** Plausible range, as in the catalogue for Germany. */
  min: number;
  max: number;
  /** Counted from the start of the latest period. */
  staleAfterDays: number;
  attribution: string;
  /** Set where a break in the series would look like a trend. */
  unclassified?: true;
  parse: (bodies: Uint8Array[]) => RegionPoints[];
  /** For files that appear late: where to get the latest values of one region by its name. */
  current?: {
    url: (name: string) => string;
    parse: (body: Uint8Array) => Point[];
  };
};

/** Add a year when Destatis has published its edition with the figures of 31 December. */
const EDITIONS = [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024];
const REGISTER =
  "https://www.destatis.de/DE/Themen/Laender-Regionen/Regionales/Gemeindeverzeichnis/Administrativ/Archiv/GV100ADJ";
const LABOUR =
  "https://statistik.arbeitsagentur.de/Statistikdaten/Detail/Aktuell/iiia4";

const only =
  (parse: (body: Uint8Array) => RegionPoints[]) => (bodies: Uint8Array[]) =>
    bodies.flatMap(parse);

function eurostat(
  dataset: string,
  level: "districts" | "states",
  filter: string,
  select: Record<string, string>,
): Pick<
  RegionalDefinition,
  | "source"
  | "urls"
  | "levels"
  | "regionCode"
  | "frequency"
  | "attribution"
  | "parse"
> {
  const regions =
    level === "districts"
      ? "geoLevel=nuts3"
      : ["DE", ...Object.values(STATE_NUTS)]
          .map((geo) => `geo=${geo}`)
          .join("&");
  return {
    source: "eurostat",
    urls: [
      `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/${dataset}?${filter}&${regions}&format=JSON`,
    ],
    levels: level === "districts" ? ["district"] : ["country", "state"],
    regionCode: "nuts",
    frequency: "year",
    attribution: `Quelle: Eurostat, Datensatz ${dataset}`,
    parse: only((body) => parseEurostatRegions(parseJsonBody(body), select)),
  };
}

const RATE = {
  indicator: "unemployment_rate",
  source: "labour_agency",
  regionCode: "official",
  frequency: "month",
  min: 0,
  max: 60,
  staleAfterDays: 100,
  attribution: "Quelle: Statistik der Bundesagentur für Arbeit",
} as const;
const AGE = {
  indicator: "median_age",
  min: 20,
  max: 70,
  staleAfterDays: 800,
} as const;
const GDP = {
  indicator: "gdp_per_capita",
  min: 5_000,
  max: 400_000,
  staleAfterDays: 1_400,
} as const;

export const REGIONAL_CATALOGUE: RegionalDefinition[] = [
  {
    id: "inhabitants",
    indicator: "inhabitants",
    source: "destatis",
    urls: EDITIONS.map(
      (year) => `${REGISTER}/GV100AD3112${year}.zip?__blob=publicationFile`,
    ),
    regionCode: "official",
    frequency: "year",
    min: 0, // some areas are uninhabited
    max: 100_000_000,
    staleAfterDays: 1_300, // editions appear more than a year after their date
    attribution:
      "Quelle: Statistisches Bundesamt (Destatis), Gemeindeverzeichnis; Summen: eigene Berechnung",
    levels: ["country", "state", "district", "municipality"],
    unclassified: true, // the census of 2022 is the basis from 2024 on
    parse: parseInhabitants,
  },
  {
    id: "unemployment_rate.states",
    ...RATE,
    urls: [
      `${LABOUR}/zr-alo-bl/zr-alo-bl-dwolr-0-xlsx.xlsx?__blob=publicationFile`,
    ],
    levels: ["country", "state"],
    parse: only(parseStateRates),
  },
  {
    id: "unemployment_rate.districts",
    ...RATE,
    urls: [
      `${LABOUR}/kreise-arbeitslosenquoten/arbeitslosenquoten-k-0-xlsx.xlsx?__blob=publicationFile`,
    ],
    levels: ["district"],
    parse: only(parseDistrictRates),
    current: { url: currentRateUrl, parse: parseCurrentRate },
  },
  {
    id: "median_age.states",
    ...AGE,
    ...eurostat("demo_r_pjanind2", "states", "indic_de=MEDAGEPOP", {
      unit: "YR",
    }),
  },
  {
    id: "median_age.districts",
    ...AGE,
    ...eurostat("demo_r_pjanind3", "districts", "indic_de=MEDAGEPOP", {
      unit: "YR",
    }),
  },
  {
    id: "gdp_per_capita.states",
    ...GDP,
    ...eurostat("nama_10r_2gdp", "states", "unit=EUR_HAB", {}),
  },
  {
    id: "gdp_per_capita.districts",
    ...GDP,
    staleAfterDays: 1_600, // a year later than the states
    ...eurostat("nama_10r_3gdp", "districts", "unit=EUR_HAB", {}),
  },
  {
    id: "company_insolvencies",
    indicator: "company_insolvencies",
    source: "destatis",
    urls: [
      "https://genesis.destatis.de/genesisWS/downloads/00/tables/52411-0160_00.csv",
    ],
    regionCode: "official",
    frequency: "year",
    min: 0,
    max: 100_000,
    staleAfterDays: 950,
    attribution:
      "Quelle: Statistisches Bundesamt (Destatis), Tabelle 52411-0160, dl-de/by-2-0; Deutschland: Summe der Länder",
    levels: ["country", "state"],
    parse: only(parseInsolvencies),
  },
];
