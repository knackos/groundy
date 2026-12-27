import { z } from "zod";
import type { Point } from "@/domain/types";
import { SourceFormatError, toSeries, type RegionPoints } from "./format";

const answerSchema = z.object({
  id: z.array(z.string()),
  size: z.array(z.number().int().positive()),
  dimension: z.record(
    z.string(),
    z.object({
      category: z.object({ index: z.record(z.string(), z.number().int()) }),
    }),
  ),
  value: z.record(z.string(), z.number().nullable()),
  status: z.record(z.string(), z.string()).optional(),
});

type Answer = z.infer<typeof answerSchema>;

/**
 * One series from a JSON-stat answer. `select` must name a category for every dimension that has
 * more than one.
 */
export function parseEurostatJson(
  body: unknown,
  select: Record<string, string>,
): Point[] {
  return toSeries(readPoints(parseAnswer(body), select));
}

/** The series of all German regions in an answer. Regions without values are left out. */
export function parseEurostatRegions(
  body: unknown,
  select: Record<string, string>,
): RegionPoints[] {
  const answer = parseAnswer(body);
  const regions = Object.keys(answer.dimension.geo?.category.index ?? {})
    .filter((geo) => geo.startsWith("DE"))
    .flatMap((geo) => {
      const points = readPoints(answer, { ...select, geo });
      return points.length > 0
        ? [{ region: geo, points: toSeries(points) }]
        : [];
    });
  if (regions.length === 0) throw new SourceFormatError("no regions found");
  return regions;
}

function parseAnswer(body: unknown): Answer {
  const parsed = answerSchema.safeParse(body);
  if (!parsed.success) throw new SourceFormatError(parsed.error.message);
  if (parsed.data.id.length !== parsed.data.size.length) {
    throw new SourceFormatError("id and size do not match");
  }
  return parsed.data;
}

/** Values are stored flat, row by row in the order of `id`. */
function readPoints(
  { id, size, dimension, value, status }: Answer,
  select: Record<string, string>,
): Point[] {
  for (const name of Object.keys(select)) {
    if (!id.includes(name)) throw new SourceFormatError(`no dimension ${name}`);
  }

  let offset = 0;
  let timeStride = 0;
  let stride = 1;
  for (let i = id.length - 1; i >= 0; i--) {
    const name = id[i] ?? "";
    if (name === "time") timeStride = stride;
    else offset += stride * position(name, size[i] ?? 0);
    stride *= size[i] ?? 0;
  }

  function position(name: string, count: number): number {
    const wanted = select[name];
    if (wanted === undefined) {
      if (count === 1) return 0;
      throw new SourceFormatError(`dimension ${name} needs a selection`);
    }
    const found = dimension[name]?.category.index[wanted];
    if (found === undefined) {
      throw new SourceFormatError(`dimension ${name} has no ${wanted}`);
    }
    return found;
  }

  const periods = Object.entries(dimension.time?.category.index ?? {});
  return periods.flatMap(([period, i]): Point[] => {
    const key = String(offset + i * timeStride);
    const number = value[key];
    if (number === undefined || number === null) return [];
    return [
      {
        period: periodStart(period),
        value: number,
        provisional: status?.[key]?.includes("p") ?? false,
      },
    ];
  });
}

/** First day of "2026-Q1" or "2026". */
function periodStart(period: string): string {
  const [, year, quarter] = /^(\d{4})(?:-Q([1-4]))?$/.exec(period) ?? [];
  if (!year) throw new SourceFormatError(`invalid period "${period}"`);
  const month = quarter ? Number(quarter) * 3 - 2 : 1;
  return `${year}-${String(month).padStart(2, "0")}-01`;
}
