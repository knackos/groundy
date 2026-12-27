import { z } from "zod";
import type { Point } from "@/domain/types";
import { SourceFormatError, toSeries } from "./format";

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

/**
 * Quarterly series from a JSON-stat answer. Values are stored flat, row by row in the order
 * of `id`. `select` must name a category for every dimension that has more than one.
 */
export function parseEurostatJson(
  body: unknown,
  select: Record<string, string>,
): Point[] {
  const parsed = answerSchema.safeParse(body);
  if (!parsed.success) throw new SourceFormatError(parsed.error.message);
  const { id, size, dimension, value, status } = parsed.data;
  if (id.length !== size.length) {
    throw new SourceFormatError("id and size do not match");
  }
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

  const quarters = Object.entries(dimension.time?.category.index ?? {});
  return toSeries(
    quarters.flatMap(([quarter, i]): Point[] => {
      const key = String(offset + i * timeStride);
      const number = value[key];
      if (number === undefined || number === null) return [];
      return [
        {
          period: quarterPeriod(quarter),
          value: number,
          provisional: status?.[key]?.includes("p") ?? false,
        },
      ];
    }),
  );
}

function quarterPeriod(quarter: string): string {
  const [, year, number] = /^(\d{4})-Q([1-4])$/.exec(quarter) ?? [];
  if (!year) throw new SourceFormatError(`invalid quarter "${quarter}"`);
  return `${year}-${String(Number(number) * 3 - 2).padStart(2, "0")}-01`;
}
