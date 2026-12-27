"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import type { Frequency, Point } from "@/domain/types";
import { useSeriesFormat, type ValueFormat } from "./format";

export type TableSeries = ValueFormat & {
  label: string;
  frequency: Frequency;
  points: Point[];
};

/** The values behind a chart, latest first. */
export function DataTable({
  series,
  highlighted,
}: {
  series: TableSeries[];
  highlighted?: Set<string>;
}) {
  const t = useTranslations();
  const format = useSeriesFormat();
  const [open, setOpen] = useState(false);

  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{t("table.show")}</summary>
      {open && (
        <div className="tables">
          {series.map((entry, i) => (
            <div className="table-scroll" key={entry.label} tabIndex={0}>
              <table>
                <caption>{entry.label}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t("table.period")}</th>
                    <th scope="col">{t("table.value")}</th>
                    <th scope="col">{t("table.remark")}</th>
                  </tr>
                </thead>
                <tbody>
                  {entry.points.toReversed().map((point) => (
                    <tr key={point.period}>
                      <th scope="row">
                        {format.period(point.period, entry.frequency)}
                      </th>
                      <td>{format.value(point.value, entry)}</td>
                      <td>
                        {[
                          i === 0 &&
                            highlighted?.has(point.period) &&
                            t("table.cheap"),
                          point.provisional && t("provisional"),
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </details>
  );
}
