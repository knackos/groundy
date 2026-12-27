import { useFormatter, useTranslations } from "next-intl";
import { monthNumber } from "@/domain/period";
import type { Frequency } from "@/domain/types";

/** How the numbers of a series are written. */
export type ValueFormat = { unit: string; decimals: number };

/** German texts for periods, values and dates. Works in server and client components. */
export function useSeriesFormat() {
  const t = useTranslations();
  const format = useFormatter();

  const number = (value: number, decimals: number) =>
    format.number(value, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      signDisplay: "negative",
    });

  return {
    number,
    value: (value: number, { unit, decimals }: ValueFormat) => {
      const text = number(value, decimals);
      switch (unit) {
        case "percent":
        case "eur":
        case "years":
          return t(unit, { value: text });
        default:
          return text;
      }
    },
    period: (period: string, frequency: Frequency) => {
      const year = period.slice(0, 4);
      if (frequency === "year") return year;
      if (frequency === "quarter") {
        const quarter = Math.floor((monthNumber(period) % 12) / 3) + 1;
        return t("quarter", { quarter, year });
      }
      return format.dateTime(new Date(`${period}T00:00:00Z`), {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
    },
    date: (iso: string) =>
      format.dateTime(new Date(iso), {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }),
  };
}
