import { buildAffordabilityIndex } from "@/domain/affordability";
import { yearOverYear } from "@/domain/inflation";
import type { Frequency, Point } from "@/domain/types";
import { parseBundesbankCsv } from "./bundesbank";
import { parseEcbDailyCsv } from "./ecb";
import { parseEurostatJson } from "./eurostat";
import { parseJsonBody } from "./format";

export type SourceKey =
  "ecb" | "bundesbank" | "eurostat" | "destatis" | "labour_agency";
export type SourcedIndicator =
  | "deposit_rate"
  | "mortgage_rate"
  | "pfandbrief_yield"
  | "cpi"
  | "house_price_index"
  | "disposable_income"
  | "population"
  | "gdp_growth";
export type DerivedIndicator = "inflation" | "affordability_index";
/** Indicators that exist for many regions, see regional-catalogue.ts. */
export type RegionalIndicator =
  | "inhabitants"
  | "unemployment_rate"
  | "median_age"
  | "gdp_per_capita"
  | "company_insolvencies";
export type IndicatorKey =
  SourcedIndicator | DerivedIndicator | RegionalIndicator;

export type SeriesDefinition = {
  indicator: SourcedIndicator;
  source: SourceKey;
  url: string;
  externalKey: string;
  frequency: Frequency;
  unit: "percent" | "index" | "million_eur" | "thousand_persons";
  /** Plausible range: a value outside means the answer is wrong, not that the market moved. */
  min: number;
  max: number;
  /** Counted from the start of the latest period. */
  staleAfterDays: number;
  /** Where the terms of the provider ask for more than its name. */
  attribution?: string;
  parse: (body: string) => Point[];
};

export type DerivedDefinition = {
  indicator: DerivedIndicator;
  frequency: Frequency;
  inputs: SourcedIndicator[];
  /** Raise it when the formula changes. */
  formulaVersion: number;
  staleAfterDays: number;
  /** Names the inputs, as their terms require. */
  attribution: string;
  compute: (input: (indicator: SourcedIndicator) => Point[]) => Point[];
};

function bundesbank(
  dataset: string,
  key: string,
): Pick<
  SeriesDefinition,
  "source" | "url" | "externalKey" | "frequency" | "parse"
> {
  return {
    source: "bundesbank",
    url: `https://api.statistiken.bundesbank.de/rest/data/${dataset}/${key}?format=csv&lang=de`,
    externalKey: `${dataset}.${key}`,
    frequency: "month",
    parse: parseBundesbankCsv,
  };
}

function eurostat(
  dataset: string,
  filter: string,
  select: Record<string, string>,
): Pick<
  SeriesDefinition,
  "source" | "url" | "externalKey" | "frequency" | "attribution" | "parse"
> {
  return {
    source: "eurostat",
    attribution: `Quelle: Eurostat, Datensatz ${dataset}`,
    url: `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/${dataset}?geo=DE&${filter}&format=JSON`,
    externalKey: [dataset, "DE", ...Object.values(select)].join("."),
    frequency: "quarter",
    parse: (body) => parseEurostatJson(parseJsonBody(body), select),
  };
}

export const CATALOGUE: SeriesDefinition[] = [
  {
    indicator: "deposit_rate",
    source: "ecb",
    url: "https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.DFR.LEV?format=csvdata",
    externalKey: "FM.D.U2.EUR.4F.KR.DFR.LEV",
    frequency: "month",
    unit: "percent",
    min: -2,
    max: 20,
    staleAfterDays: 70,
    parse: parseEcbDailyCsv,
  },
  {
    indicator: "mortgage_rate",
    ...bundesbank("BBIM1", "M.DE.B.A2C.A.R.A.2250.EUR.N"),
    unit: "percent",
    min: -2,
    max: 20,
    staleAfterDays: 120,
  },
  {
    indicator: "pfandbrief_yield",
    ...bundesbank("BBSIS", "M.I.UMR.RD.EUR.MFISX.B.X100.A.R.A.A._Z._Z.A"),
    unit: "percent",
    min: -2,
    max: 20,
    staleAfterDays: 120,
  },
  {
    indicator: "cpi",
    ...bundesbank("BBDP1", "M.DE.N.VPI.C.A00000.I20.A"),
    attribution:
      "Quelle: Statistisches Bundesamt (Destatis), abgerufen über Deutsche Bundesbank",
    unit: "index",
    min: 10,
    max: 1000,
    staleAfterDays: 120,
  },
  {
    indicator: "house_price_index",
    ...eurostat("prc_hpi_q", "purchase=TOTAL", { unit: "I25_Q" }),
    unit: "index",
    min: 10,
    max: 1000,
    staleAfterDays: 300,
  },
  {
    indicator: "disposable_income",
    ...eurostat("nasq_10_nf_tr", "na_item=B6G&sector=S14_S15&direct=RECV", {
      unit: "CP_MEUR",
      s_adj: "NSA",
    }),
    unit: "million_eur",
    min: 100_000,
    max: 5_000_000,
    staleAfterDays: 300,
  },
  {
    indicator: "population",
    ...eurostat("namq_10_pe", "na_item=POP_NC", {
      unit: "THS_PER",
      s_adj: "NSA",
    }),
    unit: "thousand_persons",
    min: 50_000,
    max: 120_000,
    staleAfterDays: 300,
  },
  {
    indicator: "gdp_growth",
    ...eurostat("namq_10_gdp", "na_item=B1GQ&unit=CLV_PCH_SM", {
      s_adj: "SCA",
    }),
    unit: "percent",
    min: -30,
    max: 30,
    staleAfterDays: 240,
  },
];

export const DERIVED: DerivedDefinition[] = [
  {
    indicator: "inflation",
    frequency: "month",
    inputs: ["cpi"],
    formulaVersion: 1,
    staleAfterDays: 120,
    attribution:
      "Eigene Berechnung auf Grundlage des Verbraucherpreisindex. Quelle der Ausgangsdaten: Statistisches Bundesamt (Destatis), abgerufen über Deutsche Bundesbank",
    compute: (input) => yearOverYear(input("cpi")),
  },
  {
    indicator: "affordability_index",
    frequency: "quarter",
    inputs: [
      "house_price_index",
      "mortgage_rate",
      "disposable_income",
      "population",
    ],
    formulaVersion: 1,
    staleAfterDays: 300,
    attribution:
      "Eigene Berechnung. Quellen der Ausgangsdaten: Eurostat, Datensätze prc_hpi_q, nasq_10_nf_tr und namq_10_pe; Deutsche Bundesbank. Eurostat ist für die Berechnung nicht verantwortlich",
    compute: (input) =>
      buildAffordabilityIndex({
        housePrices: input("house_price_index"),
        mortgageRates: input("mortgage_rate"),
        income: input("disposable_income"),
        population: input("population"),
      }),
  },
];
