import type { Point } from "@/domain/types";

/** The answer of a source does not have the expected form. Nothing from it may be stored. */
export class SourceFormatError extends Error {
  override name = "SourceFormatError";
}

/** The values of one region, which goes by the code that the source uses. */
export type RegionPoints = { region: string; name?: string; points: Point[] };

export function parseJsonBody(body: string | Uint8Array): unknown {
  try {
    return JSON.parse(
      typeof body === "string" ? body : new TextDecoder().decode(body),
    );
  } catch {
    throw new SourceFormatError("the answer is not JSON");
  }
}

/** A plain decimal number, or `null` for a gap. An empty cell must never become 0. */
export function parseDecimal(text: string): number | null {
  return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : null;
}

/** First day of the month for "2026-04", as long as the month exists. */
export function monthStart(month: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new SourceFormatError(`invalid month "${month}"`);
  }
  return `${month}-01`;
}

/** Sorts the points and rejects empty or ambiguous series. */
export function toSeries(points: Point[]): Point[] {
  if (points.length === 0) throw new SourceFormatError("no values found");
  const sorted = points.toSorted((a, b) => (a.period < b.period ? -1 : 1));
  sorted.forEach((point, i) => {
    if (point.period === sorted[i + 1]?.period) {
      throw new SourceFormatError(`several values for ${point.period}`);
    }
  });
  return sorted;
}
