import { CATALOGUE } from "@/sources/catalogue";
import { fixture } from "./fixtures";

/** The recorded answer for each sourced indicator. */
export const FIXTURE_FILES: Record<string, string> = {
  deposit_rate: "ecb-deposit-rate.csv",
  mortgage_rate: "bundesbank-mortgage-rate.csv",
  pfandbrief_yield: "bundesbank-pfandbrief.csv",
  cpi: "bundesbank-cpi.csv",
  house_price_index: "eurostat-hpi.json",
  disposable_income: "eurostat-income.json",
  population: "eurostat-population.json",
  gdp_growth: "eurostat-gdp.json",
};

export function fixtureBody(url: string): string {
  const definition = CATALOGUE.find((candidate) => candidate.url === url);
  const file = definition && FIXTURE_FILES[definition.indicator];
  if (!file) throw new Error(`no recorded answer for ${url}`);
  return fixture(file);
}
