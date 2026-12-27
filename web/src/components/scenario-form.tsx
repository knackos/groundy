"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { applyScenario } from "@/domain/affordability";
import { useSeriesFormat } from "./format";

/** Shows how the index would change with other rates and prices, all else being equal. */
export function ScenarioForm({
  quarter,
  index,
  ratePercent,
}: {
  quarter: string;
  index: number;
  ratePercent: number;
}) {
  const t = useTranslations("scenario");
  const format = useSeriesFormat();
  const [rateDelta, setRateDelta] = useState(0);
  const [priceDeltaPercent, setPriceDelta] = useState(0);

  const rate = (value: number) =>
    format.value(Math.max(0, value), { unit: "percent", decimals: 2 });
  const result = applyScenario({
    index,
    ratePercent,
    rateDelta,
    priceDeltaPercent,
  });

  return (
    <div className="scenario">
      <p>
        <strong>{t("label")}</strong>
      </p>
      <p>
        {t("base", {
          quarter: format.period(quarter, "quarter"),
          rate: rate(ratePercent),
        })}
      </p>
      <label>
        <span>{t("rate")}</span>
        <input
          type="range"
          min={-3}
          max={3}
          step={0.25}
          value={rateDelta}
          onChange={(event) => setRateDelta(event.target.valueAsNumber)}
        />
      </label>
      <p>
        {t("rateChange", {
          delta: format.number(rateDelta, 2, true),
          rate: rate(ratePercent + rateDelta),
        })}
      </p>
      <label>
        <span>{t("price")}</span>
        <input
          type="range"
          min={-30}
          max={30}
          step={1}
          value={priceDeltaPercent}
          onChange={(event) => setPriceDelta(event.target.valueAsNumber)}
        />
      </label>
      <p>
        {t("priceChange", { delta: format.number(priceDeltaPercent, 0, true) })}
      </p>
      <p role="status" className="scenario-result">
        {t("result", {
          newValue: format.number(result, 1),
          oldValue: format.number(index, 1),
        })}
      </p>
    </div>
  );
}
