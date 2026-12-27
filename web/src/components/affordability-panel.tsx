import { useTranslations } from "next-intl";
import { cheapPeriods } from "@/domain/affordability";
import { shareLower } from "@/domain/classify";
import type { SeriesView } from "@/read/market-reader";
import { useSeriesFormat } from "./format";
import { SeriesChart } from "./series-chart";
import { SourceNote } from "./source-note";

/** The affordability curve with a neutral reading of its latest value. */
export function AffordabilityPanel({ series }: { series: SeriesView }) {
  const t = useTranslations("affordability");
  const label = useTranslations("indicators")("affordability_index");
  const format = useSeriesFormat();
  const first = series.points[0];
  const latest = series.points.at(-1);
  if (!first || !latest) return null;

  const jahr = first.period.slice(0, 4);
  return (
    <>
      <p className="summary">
        {t("summary", {
          quartal: format.period(latest.period, series.frequency),
          prozent: Math.round(shareLower(series.points) * 100),
          jahr,
        })}
      </p>
      <SeriesChart
        name={t("title")}
        series={[{ ...chartFields(series), label, axis: "left" }]}
        highlighted={[...cheapPeriods(series.points)]}
      />
      <p>{t("highlight")}</p>
      <p>{t("note", { jahr })}</p>
      <SourceNote series={series} />
    </>
  );
}

/** The part of a series that is sent to the browser. */
export function chartFields(series: SeriesView) {
  const { points, frequency, unit, decimals } = series;
  return { points, frequency, unit, decimals };
}
