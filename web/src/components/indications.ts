import type { Noise } from "@/domain/noise";
import type { Climate, ClimateValue, SeriesView } from "@/read";
import type { IndicatorKey } from "@/sources/catalogue";
import type { TileKey } from "./tile-layout";

/** What a figure means for somebody who wants to buy and live there. */
export type Mark = "favourable" | "unfavourable" | "neutral";

type JudgedReason =
  | "burden"
  | "rates"
  | "prices"
  | "growth"
  | "unemployment"
  | "insolvencies"
  | keyof Climate;
type NeutralReason = "inflation" | "inhabitants" | "age" | "gdpPerCapita";
type SingleReason =
  | NeutralReason
  | "noise"
  | "facility"
  | "noTrend"
  | "unmapped"
  | "noValue"
  | "unavailable";
/** A key below `overview.reasons`. */
export type ReasonKey = `${JudgedReason}.${Mark}` | SingleReason;
/** What has to stand below `overview.reasons`. */
export type ReasonTexts = Record<JudgedReason, Record<Mark, string>> &
  Record<SingleReason, string>;

/** `mark` is `null` if nothing can be said. The reason then says why. */
export type Indication = { mark: Mark | null; reason: ReasonKey };

export type Overviewed = TileKey | "affordability_index" | "gdp_per_capita";

const UNAVAILABLE: Indication = { mark: null, reason: "unavailable" };

/** The burden is scaled so that its average is 100. */
const BURDEN = { low: 95, high: 105 };
/** In percent. */
const GROWTH = 0.3;

/** Falling is good for a buyer, rising is not. */
const FALLING_IS_GOOD: Partial<Record<IndicatorKey, JudgedReason>> = {
  mortgage_rate: "rates",
  deposit_rate: "rates",
  pfandbrief_yield: "rates",
  house_price_index: "prices",
  unemployment_rate: "unemployment",
  company_insolvencies: "insolvencies",
};
const NEVER_JUDGED: Partial<Record<IndicatorKey, NeutralReason>> = {
  inflation: "inflation",
  inhabitants: "inhabitants",
  median_age: "age",
  gdp_per_capita: "gdpPerCapita",
};
const TREND_MARKS = {
  down: "favourable",
  up: "unfavourable",
  flat: "neutral",
} as const;

export function indicateSeries({
  indicator,
  points,
  classification,
}: SeriesView): Indication {
  const value = points.at(-1)?.value;
  if (value === undefined) return UNAVAILABLE;
  if (indicator === "affordability_index") {
    return judged("burden", lowIsGood(value, BURDEN));
  }
  if (indicator === "gdp_growth") {
    return judged("growth", highIsGood(value, { low: -GROWTH, high: GROWTH }));
  }
  const neutral = NEVER_JUDGED[indicator];
  if (neutral) return { mark: "neutral", reason: neutral };
  const reason = FALLING_IS_GOOD[indicator];
  if (!reason) throw new Error(`there is no rule for ${indicator}`);
  return classification
    ? judged(reason, TREND_MARKS[classification.trend])
    : { mark: null, reason: "noTrend" };
}

/** Compares a point with the average of Germany. */
export function indicateClimate(
  kind: keyof Climate,
  climate: ClimateValue | undefined,
): Indication {
  if (!climate) return UNAVAILABLE;
  if (climate.value === null) return { mark: null, reason: "noValue" };
  const ratio = climate.value / climate.average;
  return judged(
    kind,
    kind === "sun"
      ? highIsGood(ratio, { low: 0.95, high: 1.05 })
      : lowIsGood(ratio, { low: 0.9, high: 1.1 }),
  );
}

/** The maps only begin where noise is a burden, so every level counts and a gap says nothing. */
export function indicateNoise({ day, night }: Noise): Indication {
  if (typeof day !== "string" || typeof night !== "string") {
    return { mark: "unfavourable", reason: "noise" };
  }
  return day === "unmapped" && night === "unmapped"
    ? { mark: null, reason: "unmapped" }
    : UNAVAILABLE;
}

const judged = (reason: JudgedReason, mark: Mark): Indication => ({
  mark,
  reason: `${reason}.${mark}`,
});

type Limits = { low: number; high: number };

const highIsGood = (value: number, { low, high }: Limits): Mark =>
  value >= high ? "favourable" : value <= low ? "unfavourable" : "neutral";

const lowIsGood = (value: number, { low, high }: Limits): Mark =>
  value <= low ? "favourable" : value >= high ? "unfavourable" : "neutral";
