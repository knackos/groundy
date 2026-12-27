import { useTranslations } from "next-intl";
import type { SeriesView } from "@/read/market-reader";
import { useSeriesFormat } from "./format";

/** Region, source and age of the values, required next to every figure. */
export function SourceNote({ series }: { series: SeriesView }) {
  const t = useTranslations();
  const format = useSeriesFormat();
  const latest = series.points.at(-1);
  return (
    <p className="source-note">
      {t("source.region", { region: series.region.name })}
      {" · "}
      <a href={series.source.url} rel="noreferrer">
        {series.source.attribution}
      </a>
      {latest && (
        <>
          {" · "}
          {t("source.retrieved", {
            period: format.period(latest.period, series.frequency),
            date: format.date(series.retrievedAt),
          })}
        </>
      )}
      {series.stale && <strong> {t("stale")}</strong>}
    </p>
  );
}
