import { directionOf } from "@/domain/classify";
import type { Facilities } from "@/domain/facilities";
import type { Noise } from "@/domain/noise";
import type { Climate, ClimateValue, SeriesView } from "@/read";
import type { IndicatorKey } from "@/sources/catalogue";
import { visiblePoints, type Range } from "./chart-options";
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
  | "unclear"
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

/** Next to the average of the period. */
const BURDEN = { low: 0.95, high: 1.05 };
/** In percentage points next to the average of the period. */
const GROWTH = { low: -0.5, high: 0.5 };

/** Interest rates move together, so they count as one figure. */
export const RATES: IndicatorKey[] = [
  "mortgage_rate",
  "deposit_rate",
  "pfandbrief_yield",
];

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
/** Its neutral mark is a fixed rule and says nothing about the current values. */
export const isNeverJudged = (indicator: IndicatorKey): boolean =>
  indicator in NEVER_JUDGED;
const AVERAGED: IndicatorKey[] = ["gdp_growth", "affordability_index"];
const TREND_MARKS = {
  down: "favourable",
  up: "unfavourable",
  flat: "neutral",
} as const;

/** What is needed of a series to judge it. */
export type JudgedSeries = Pick<
  SeriesView,
  "indicator" | "points" | "flatThreshold"
>;

export const averageOf = (points: { value: number }[]): number =>
  points.reduce((total, { value }) => total + value, 0) / points.length;

/** Judges the latest value and the direction within the range. */
export function indicateSeries(
  { indicator, points: all, flatThreshold }: JudgedSeries,
  range: Range,
): Indication {
  const points = visiblePoints([all], range)[0] ?? [];
  const latest = points.at(-1);
  if (!latest) return UNAVAILABLE;
  const neutral = NEVER_JUDGED[indicator];
  if (neutral) return { mark: "neutral", reason: neutral };

  const average = averageOf(points);
  const reason = FALLING_IS_GOOD[indicator];
  if (!reason && !AVERAGED.includes(indicator)) {
    throw new Error(`there is no rule for ${indicator}`);
  }
  if (points.length < 2) return { mark: null, reason: "noTrend" };
  if (reason) {
    const direction = directionOf(points, flatThreshold);
    // A line through years of falling and a steep rise points down, although the value is high.
    const contradicted =
      (direction === "down" && latest.value > average) ||
      (direction === "up" && latest.value < average);
    return contradicted
      ? { mark: "neutral", reason: "unclear" }
      : judged(reason, TREND_MARKS[direction]);
  }
  return indicator === "gdp_growth"
    ? judged("growth", highIsGood(latest.value - average, GROWTH))
    : judged("burden", lowIsGood(latest.value / average, BURDEN));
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

/** However many there are, they count as one figure. `null` if none was found, which says nothing. */
export const indicateFacilities = ({
  found,
}: Pick<Facilities, "found">): Indication | null =>
  found.length > 0 ? { mark: "unfavourable", reason: "facility" } : null;

const judged = (reason: JudgedReason, mark: Mark): Indication => ({
  mark,
  reason: `${reason}.${mark}`,
});

type Limits = { low: number; high: number };

const highIsGood = (value: number, { low, high }: Limits): Mark =>
  value >= high ? "favourable" : value <= low ? "unfavourable" : "neutral";

const lowIsGood = (value: number, { low, high }: Limits): Mark =>
  value <= low ? "favourable" : value >= high ? "unfavourable" : "neutral";
