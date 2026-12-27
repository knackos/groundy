import type { Point } from "@/domain/types";
import { monthStart, parseDecimal, toSeries } from "./format";

const ROW = /^(\d{4}-\d{2});([^;]*);?(.*)$/;

/** Monthly series as CSV: `2026-10;4,26;Vorläufiger Wert`, preceded by descriptive rows. */
export function parseBundesbankCsv(text: string): Point[] {
  const points = text.split(/\r?\n/).flatMap((line): Point[] => {
    const [, month, cell, flags] = ROW.exec(line) ?? [];
    if (month === undefined || cell === undefined) return [];
    const value = parseDecimal(cell.trim().replace(",", "."));
    if (value === null) return [];
    return [
      {
        period: monthStart(month),
        value,
        provisional: flags?.includes("Vorläufiger Wert") ?? false,
      },
    ];
  });
  return toSeries(points);
}
