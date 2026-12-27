"use client";

import { useTranslations } from "next-intl";
import { useMemo, type ReactNode } from "react";
import { CHART_COLORS } from "./chart-options";
import {
  assignAxes,
  COMPARABLE,
  COMPARISON_STORE,
  parseComparison,
  toggleComparison,
} from "./comparison";
import type { TableSeries } from "./data-table";
import { SeriesChart } from "./series-chart";
import { store, useStored } from "./stored";
import type { TileKey } from "./tile-layout";
import { useDarkMode } from "./use-dark-mode";

export type Comparable = {
  /** `null` if the values cannot be shown at the moment. */
  series: Omit<TableSeries, "label"> | null;
  source: ReactNode;
};

/** The indicators chosen by the visitor in one chart. The choice is kept in this browser only. */
export function ComparisonChart({
  indicators,
}: {
  indicators: Record<TileKey, Comparable>;
}) {
  const t = useTranslations("comparison");
  const label = useTranslations("indicators");
  const unavailable = useTranslations()("unavailable");
  const colors = CHART_COLORS[useDarkMode() ? "dark" : "light"].series;
  const stored = useStored(COMPARISON_STORE);
  const selected = useMemo(() => parseComparison(stored), [stored]);

  const series = useMemo(() => {
    const chosen = selected.flatMap((key) => {
      const values = indicators[key].series;
      return values
        ? [{ ...values, label: label(key), slot: COMPARABLE.indexOf(key) }]
        : [];
    });
    const axes = assignAxes(chosen);
    return chosen.map((entry, i) => {
      const axis = axes[i] ?? "left";
      return {
        ...entry,
        axis,
        axisName: axis === "right" ? t("percentAxis") : undefined,
      };
    });
  }, [selected, indicators, label, t]);

  return (
    <>
      <fieldset>
        <legend>{t("legend")}</legend>
        {COMPARABLE.map((key, slot) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={selected.includes(key)}
              style={{ accentColor: colors[slot] }}
              onChange={() =>
                store(
                  COMPARISON_STORE,
                  JSON.stringify(toggleComparison(selected, key)),
                )
              }
            />
            {label(key)}
            {!indicators[key].series && ` (${unavailable})`}
          </label>
        ))}
      </fieldset>
      {series.length > 0 ? (
        <SeriesChart name={t("title")} series={series} />
      ) : (
        <p role="status">{selected.length > 0 ? unavailable : t("empty")}</p>
      )}
      {["house_price_index", "mortgage_rate"].every((key) =>
        selected.some((other) => other === key),
      ) && <p>{t("note")}</p>}
      {selected.map((key) => (
        <div key={key}>{indicators[key].source}</div>
      ))}
    </>
  );
}
