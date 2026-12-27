import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Point } from "@/domain/types";
import {
  CATALOGUE,
  DERIVED,
  type IndicatorKey,
  type SourcedIndicator,
  type SourceKey,
} from "@/sources/catalogue";
import {
  findPlace,
  findRegion,
  recordedPoints,
  searchFixturePlaces,
} from "./fixture-places";
import type { MarketReader, SeriesView } from "./market-reader";
import type { Place, PlaceHits } from "./region";
import { regionalDefinition, toSeriesView } from "./series-view";

/** When the answers in test/fixtures were recorded. */
export const RECORDED_AT = "2026-12-27T12:00:00.000Z";

export const FIXTURE_FILES: Record<SourcedIndicator, string> = {
  deposit_rate: "ecb-deposit-rate.csv",
  mortgage_rate: "bundesbank-mortgage-rate.csv",
  pfandbrief_yield: "bundesbank-pfandbrief.csv",
  cpi: "bundesbank-cpi.csv",
  house_price_index: "eurostat-hpi.json",
  disposable_income: "eurostat-income.json",
  population: "eurostat-population.json",
  gdp_growth: "eurostat-gdp.json",
};

// Same master data as in db/migrations. A test compares both readers.
const INDICATORS: Record<
  IndicatorKey,
  { unit: string; decimals: number; flatThreshold: number }
> = {
  deposit_rate: { unit: "percent", decimals: 2, flatThreshold: 0.1 },
  mortgage_rate: { unit: "percent", decimals: 2, flatThreshold: 0.1 },
  pfandbrief_yield: { unit: "percent", decimals: 2, flatThreshold: 0.1 },
  inflation: { unit: "percent", decimals: 1, flatThreshold: 0.3 },
  gdp_growth: { unit: "percent", decimals: 1, flatThreshold: 0.3 },
  house_price_index: { unit: "index", decimals: 1, flatThreshold: 1 },
  cpi: { unit: "index", decimals: 1, flatThreshold: 1 },
  affordability_index: { unit: "index", decimals: 1, flatThreshold: 1 },
  disposable_income: { unit: "million_eur", decimals: 0, flatThreshold: 5000 },
  population: { unit: "thousand_persons", decimals: 0, flatThreshold: 50 },
  inhabitants: { unit: "persons", decimals: 0, flatThreshold: 0 },
  unemployment_rate: { unit: "percent", decimals: 1, flatThreshold: 0.2 },
  median_age: { unit: "years", decimals: 1, flatThreshold: 0.2 },
  gdp_per_capita: { unit: "eur", decimals: 0, flatThreshold: 500 },
  company_insolvencies: { unit: "cases", decimals: 0, flatThreshold: 0 },
};

const SOURCES: Record<SourceKey | "groundy", SeriesView["source"]> = {
  ecb: {
    name: "Europäische Zentralbank",
    url: "https://data.ecb.europa.eu/",
    attribution: "Quelle: EZB-Statistiken",
  },
  bundesbank: {
    name: "Deutsche Bundesbank",
    url: "https://www.bundesbank.de/de/statistiken",
    attribution: "Quelle: Deutsche Bundesbank",
  },
  eurostat: {
    name: "Eurostat",
    url: "https://ec.europa.eu/eurostat/",
    attribution: "Quelle: Eurostat",
  },
  destatis: {
    name: "Statistisches Bundesamt (Destatis)",
    url: "https://www.destatis.de/",
    attribution: "Quelle: Statistisches Bundesamt (Destatis)",
  },
  labour_agency: {
    name: "Statistik der Bundesagentur für Arbeit",
    url: "https://statistik.arbeitsagentur.de/",
    attribution: "Quelle: Statistik der Bundesagentur für Arbeit",
  },
  groundy: {
    name: "Groundy",
    url: "https://github.com/knackos/groundy",
    attribution: "Eigene Berechnung",
  },
};

/** Serves the recorded answers of the sources, for tests and for work without a database. */
export class FixtureReader implements MarketReader {
  constructor(private readonly now: () => Date = () => new Date()) {
    if (process.env.DATABASE_READ_URL) {
      throw new Error(
        "MARKET_DATA=fixture and DATABASE_READ_URL must not be set together",
      );
    }
  }

  async getSeries(
    indicator: IndicatorKey,
    regionKey: string,
  ): Promise<SeriesView | null> {
    // Lets the end-to-end tests see how a failing indicator is shown.
    if (process.env.FIXTURE_FAIL === indicator) {
      throw new Error(`${indicator} fails because of FIXTURE_FAIL`);
    }
    const region = findRegion(regionKey);
    if (!region) return null;
    const regional = regionalDefinition(indicator, region.level);
    if (regional) {
      const points = recordedPoints(regional, regionKey);
      if (points.length === 0) return null;
      return toSeriesView(
        {
          indicator,
          region,
          frequency: regional.frequency,
          ...INDICATORS[indicator],
          points,
          source: SOURCES[regional.source],
          retrievedAt: RECORDED_AT,
        },
        this.now(),
      );
    }
    if (region.level !== "country") return null;
    const sourced = CATALOGUE.find((d) => d.indicator === indicator);
    const derived = DERIVED.find((d) => d.indicator === indicator);
    const definition = sourced ?? derived;
    if (!definition) return null;

    return toSeriesView(
      {
        indicator,
        region,
        frequency: definition.frequency,
        ...INDICATORS[indicator],
        points: derived ? await this.calculate(derived) : await read(indicator),
        source: SOURCES[sourced?.source ?? "groundy"],
        retrievedAt: RECORDED_AT,
      },
      this.now(),
    );
  }

  getPlace(key: string): Promise<Place | null> {
    return Promise.resolve(findPlace(key));
  }

  searchPlaces(query: string): Promise<PlaceHits> {
    return Promise.resolve(searchFixturePlaces(query));
  }

  private async calculate({
    inputs,
    compute,
  }: (typeof DERIVED)[number]): Promise<Point[]> {
    const points = new Map<IndicatorKey, Point[]>();
    for (const input of inputs) points.set(input, await read(input));
    return compute((key) => points.get(key) ?? []);
  }
}

async function read(indicator: IndicatorKey): Promise<Point[]> {
  const definition = CATALOGUE.find((d) => d.indicator === indicator);
  if (!definition) return [];
  const file = FIXTURE_FILES[definition.indicator];
  const folder = join(process.cwd(), "test", "fixtures");
  return definition.parse(await readFile(join(folder, file), "utf8"));
}
