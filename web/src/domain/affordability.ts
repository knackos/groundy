import { addMonths } from "./period";
import type { Point } from "./types";

const TERM_MONTHS = 360;
const CHEAP_SHARE = 0.2;

/** Monthly instalment per euro borrowed: constant rate, fully repaid after 30 years. */
export function annuityFactor(ratePercent: number): number {
  const monthly = ratePercent / 1200;
  if (monthly <= 0) return 1 / TERM_MONTHS;
  // Same as m / (1 - (1 + m)^-360), but without cancellation for tiny rates.
  return monthly / -Math.expm1(-TERM_MONTHS * Math.log1p(monthly));
}

/**
 * Burden of a typical instalment per quarter, normalised to an average of 100.
 * A quarter only gets a point if every input it needs is available.
 */
export function buildAffordabilityIndex(input: {
  housePrices: Point[];
  mortgageRates: Point[];
  income: Point[];
  population: Point[];
}): Point[] {
  const rates = byPeriod(input.mortgageRates);
  const income = byPeriod(input.income);
  const population = byPeriod(input.population);

  const raw = input.housePrices.flatMap((price): Point[] => {
    const quarter = price.period;
    const monthlyRates = pick(rates, quarter, [0, 1, 2]);
    const yearlyIncome = pick(income, quarter, [-9, -6, -3, 0]);
    const people = pick(population, quarter, [0]);
    if (!monthlyRates || !yearlyIncome || !people) return [];

    const incomePerPerson = sum(yearlyIncome) / sum(people);
    return [
      {
        period: quarter,
        value:
          (price.value * annuityFactor(sum(monthlyRates) / 3)) /
          incomePerPerson,
        provisional: [price, ...monthlyRates, ...yearlyIncome, ...people].some(
          (point) => point.provisional,
        ),
      },
    ];
  });

  const mean = sum(raw) / raw.length;
  return raw.map((point) => ({ ...point, value: (point.value / mean) * 100 }));
}

/** Mean of the three monthly rates of a quarter, or `null` while one is missing. */
export function quarterlyRate(
  mortgageRates: Point[],
  quarter: string,
): number | null {
  const rates = pick(byPeriod(mortgageRates), quarter, [0, 1, 2]);
  return rates && sum(rates) / 3;
}

/** Periods in the lowest fifth of the index. */
export function cheapPeriods(index: Point[]): Set<string> {
  return new Set(
    index
      .toSorted((a, b) => a.value - b.value)
      .slice(0, Math.floor(index.length * CHEAP_SHARE))
      .map((point) => point.period),
  );
}

/** Index value after a change in rate (points) and price (percent), with unchanged income. */
export function applyScenario(input: {
  index: number;
  ratePercent: number;
  rateDelta: number;
  priceDeltaPercent: number;
}): number {
  const { index, ratePercent, rateDelta, priceDeltaPercent } = input;
  return (
    (index *
      (1 + priceDeltaPercent / 100) *
      annuityFactor(Math.max(0, ratePercent + rateDelta))) /
    annuityFactor(ratePercent)
  );
}

const byPeriod = (points: Point[]) =>
  new Map(points.map((point) => [point.period, point]));

const sum = (points: Point[]) =>
  points.reduce((total, point) => total + point.value, 0);

/** The points at the given month offsets, or `null` if one is missing. */
function pick(
  points: Map<string, Point>,
  period: string,
  offsets: number[],
): Point[] | null {
  const found = offsets.flatMap(
    (offset) => points.get(addMonths(period, offset)) ?? [],
  );
  return found.length === offsets.length ? found : null;
}
