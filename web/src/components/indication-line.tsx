import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { SeriesView } from "@/read";
import { useSeriesFormat } from "./format";
import { indicateSeries, type Indication, type Mark } from "./indications";
import type { PlaceLevel } from "./place-levels";

const SIGNS: Record<Mark, string> = {
  favourable: "+",
  unfavourable: "−",
  neutral: "○",
};

/** One figure in short: its value, and what it means for a buyer with the reason, or why nothing can be said. */
export function IndicationLine({
  name,
  value,
  note,
  indication: { mark, reason },
}: {
  name: ReactNode;
  value?: ReactNode;
  /** What else is needed to read the value correctly. */
  note?: ReactNode;
  indication: Indication;
}) {
  const t = useTranslations("overview");
  return (
    <Line name={name} value={value}>
      {mark && (
        <span className="indication-mark">
          <span className={`indication-sign ${mark}`}>{SIGNS[mark]}</span>{" "}
          {t(`marks.${mark}`)}
        </span>
      )}
      <span className="indication-reason">
        {note && <>{note} · </>}
        {t(`reasons.${reason}`)}
      </span>
    </Line>
  );
}

/** Stands in for a line until its data is there. */
export function LoadingLine({ name }: { name: string }) {
  return <Line name={name} value={useTranslations()("loading")} />;
}

function Line({
  name,
  value,
  children,
}: {
  name: ReactNode;
  value?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="indication">
      <strong className="indication-name">{name}</strong>{" "}
      <span className="indication-value">{value}</span> {children}
    </li>
  );
}

/** The latest value of a series. `level`: whose value it is, if not that of the place itself. */
export function SeriesLine({
  name,
  series,
  level,
}: {
  name: string;
  series: SeriesView | null;
  level?: PlaceLevel;
}) {
  const t = useTranslations();
  const format = useSeriesFormat();
  const latest = series?.points.at(-1);
  if (!series || !latest) {
    return (
      <IndicationLine
        name={name}
        indication={{ mark: null, reason: "unavailable" }}
      />
    );
  }
  const { classification } = series;
  const notes = [
    series.stale && t("stale"),
    classification &&
      t("classification.text", {
        percent: Math.round(classification.shareLower * 100),
        trend: t(`classification.trend.${classification.trend}`),
      }),
  ].filter(Boolean);
  return (
    <IndicationLine
      name={name}
      value={
        <>
          <strong>{format.value(latest.value, series)}</strong>{" "}
          {format.period(latest.period, series.frequency)}
          {latest.provisional && ` (${t("provisional")})`}
          {level && ` · ${level.name} (${t(`place.levels.${level.label}`)})`}
        </>
      }
      note={notes.join(" · ")}
      indication={indicateSeries(series)}
    />
  );
}
