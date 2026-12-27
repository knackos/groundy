import { useTranslations } from "next-intl";
import { useSeriesFormat } from "./format";
import type { PlaceRow } from "./place-levels";

/** Latest value of each level with its period, so that no value is taken for that of another area. */
export function PlaceTable({ rows }: { rows: PlaceRow[] }) {
  const t = useTranslations();
  const format = useSeriesFormat();
  return (
    <div className="place-table" tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th scope="col">{t("place.region")}</th>
            <th scope="col">{t("table.value")}</th>
            <th scope="col">{t("table.period")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ level, series }) => {
            const latest = series?.points.at(-1);
            return (
              <tr key={level.label}>
                <th scope="row">
                  {level.name}{" "}
                  <span className="region-level">
                    {t(`place.levels.${level.label}`)}
                  </span>
                </th>
                <td>
                  {series && latest ? format.value(latest.value, series) : "–"}
                </td>
                <td>
                  {series && latest
                    ? format.period(latest.period, series.frequency)
                    : "–"}
                  {latest?.provisional && ` (${t("provisional")})`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
