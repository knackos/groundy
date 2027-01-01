import { useTranslations } from "next-intl";
import type { SeriesView } from "@/read/market-reader";
import { chartFields } from "./chart-fields";
import { useSeriesFormat } from "./format";
import { lineSeries } from "./line-series";
import { SeriesChart } from "./series-chart";
import { SeriesReading } from "./series-line";
import { SourceNote } from "./source-note";

/** The index is scaled so that this is its average, see buildAffordabilityIndex. */
const AVERAGE = 100;

/** The affordability curve, its latest value in one sentence and how to read it. */
export function AffordabilityPanel({ series }: { series: SeriesView }) {
  const t = useTranslations("affordability");
  const label = useTranslations("indicators")("affordability_index");
  const format = useSeriesFormat();
  const first = series.points[0];
  const latest = series.points.at(-1);
  if (!first || !latest) return null;

  const year = first.period.slice(0, 4);
  const difference = Math.round(latest.value - AVERAGE);
  return (
    <>
      <p className="summary">
        {t("summary", {
          quarter: format.period(latest.period, series.frequency),
          percent: Math.abs(difference),
          direction:
            difference === 0 ? "same" : difference > 0 ? "higher" : "lower",
          year,
        })}
      </p>
      <SeriesReading series={lineSeries(series)} />
      <ul className="reading-help">
        <li>{t("high")}</li>
        <li>{t("low")}</li>
        <li>
          <span className="highlight-sample" />
          {t("highlight")}
        </li>
      </ul>
      <SeriesChart
        name={t("title")}
        series={[{ ...chartFields(series), label, axis: "left" }]}
        highlightCheap
        baseline={{ value: AVERAGE, label: t("average", { year }) }}
      />
      <details>
        <summary>{t("method")}</summary>
        <p>{t("note", { year })}</p>
      </details>
      <SourceNote series={series} />
    </>
  );
}
