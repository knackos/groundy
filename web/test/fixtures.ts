import { readFileSync } from "node:fs";
import type { Point } from "@/domain/types";

export const fixture = (name: string): string =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

export function at(points: Point[], period: string): Point {
  const point = points.find((candidate) => candidate.period === period);
  if (!point) throw new Error(`no point for ${period}`);
  return point;
}
