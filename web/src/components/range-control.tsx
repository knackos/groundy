"use client";

import { useTranslations } from "next-intl";
import { parseRange, RANGES, type Range } from "./chart-options";
import { Choice } from "./choice";
import { store, useStored } from "./stored";

const RANGE_STORAGE_KEY = "groundy.range.v1";

/** The period shown by every chart and tile, and judged by the overviews. */
export function useRange(): Range {
  return parseRange(useStored(RANGE_STORAGE_KEY));
}

/** `note`: what else to know about the choice. */
export function RangeControl({
  legend,
  note,
}: {
  legend?: string;
  note?: string;
}) {
  const t = useTranslations("range");
  const range = useRange();
  return (
    <div className="range-control">
      <Choice
        legend={legend ?? t("legend")}
        options={RANGES.map((value) => [value, t(`options.${value}`)])}
        value={range}
        onChange={(value) => store(RANGE_STORAGE_KEY, value)}
      />
      {(range === "1m" || range === "6m") && (
        <p className="source-note">{t("shortNote")}</p>
      )}
      {note && <p className="source-note">{note}</p>}
    </div>
  );
}
