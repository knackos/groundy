import { gunzipSync } from "fflate";
import type { Grid } from "@/domain/grid";
import { unzip } from "./archive";
import { SourceFormatError } from "./format";

export const CLIMATE_KEYS = ["sun", "precipitation", "wind"] as const;
export type ClimateKey = (typeof CLIMATE_KEYS)[number];
export type TextGridKey = Exclude<ClimateKey, "wind">;

/** The size of a complete grid, and how many of its cells have a value at least. */
export type GridLimits = { columns: number; rows: number; minCells: number };
export type ClimateLimits = Record<ClimateKey, GridLimits>;

export const CLIMATE_LIMITS: ClimateLimits = {
  sun: { columns: 654, rows: 866, minCells: 340_000 },
  precipitation: { columns: 654, rows: 866, minCells: 340_000 },
  wind: { columns: 720, rows: 938, minCells: 330_000 },
};

/** What a year can have in Germany, in the whole numbers of the grids (wind: 0.01 m/s). */
const RANGES: Record<ClimateKey, [number, number]> = {
  sun: [700, 1600],
  precipitation: [150, 5000],
  wind: [20, 2000],
};

export const DWD_GRIDS =
  "https://opendata.dwd.de/climate_environment/CDC/grids_germany";

/** The sum of a year: sun in kWh/m², precipitation in mm. */
export function gridUrl(key: TextGridKey, year: number): string {
  return key === "sun"
    ? `${DWD_GRIDS}/annual/radiation_global/grids_germany_annual_radiation_global_${year}.zip`
    : `${DWD_GRIDS}/annual/precipitation/grids_germany_annual_precipitation_${year}17.asc.gz`;
}

const FIELDS = [
  "ncols",
  "nrows",
  "xllcorner",
  "yllcorner",
  "cellsize",
  "nodata_value",
] as const;

/** Reads an ASCII grid. Its rows run from north to south. */
export function parseClimateGrid(
  body: Uint8Array,
  key: TextGridKey,
  limits = CLIMATE_LIMITS[key],
): Grid {
  const lines = new TextDecoder("latin1")
    .decode(unpack(body, key))
    .split(/\r?\n/);
  const header = new Map<string, number>();
  let start = 0;
  // Text of any length can come before the fields of the grid.
  while (start < lines.length && header.size < FIELDS.length) {
    const [name = "", value] = (lines[start++] ?? "").trim().split(/\s+/);
    const field = FIELDS.find((known) => known === name.toLowerCase());
    if (field) header.set(field, toNumber(value));
  }
  const field = (name: (typeof FIELDS)[number]) => {
    const value = header.get(name);
    if (value === undefined) throw new SourceFormatError(`${name} is missing`);
    return value;
  };
  const gap = field("nodata_value");
  const grid: Grid = {
    projection: "gk3",
    columns: field("ncols"),
    rows: field("nrows"),
    x: field("xllcorner"),
    y: field("yllcorner"),
    cellSize: field("cellsize"),
    values: lines
      .slice(start)
      .filter((line) => line.trim() !== "")
      .map((line) =>
        line
          .trim()
          .split(/\s+/)
          .map((text) => {
            const value = toNumber(text);
            return value === gap ? null : Math.round(value);
          }),
      ),
  };
  return checkClimateGrid(grid, key, limits);
}

/** Refuses a grid that is incomplete or has impossible values. */
export function checkClimateGrid(
  grid: Grid,
  key: ClimateKey,
  limits: GridLimits,
): Grid {
  const { columns, rows, values } = grid;
  if (
    columns !== limits.columns ||
    rows !== limits.rows ||
    values.length !== rows ||
    values.some((cells) => cells.length !== columns)
  ) {
    throw new SourceFormatError(`the grid of ${key} has another size`);
  }
  const [min, max] = RANGES[key];
  let count = 0;
  for (const value of values.flat()) {
    if (value === null) continue;
    if (value < min || value > max) {
      throw new SourceFormatError(`${key} has the impossible value ${value}`);
    }
    count++;
  }
  if (count < limits.minCells) {
    throw new SourceFormatError(`${key} has only ${count} cells with a value`);
  }
  return grid;
}

function unpack(body: Uint8Array, key: TextGridKey): Uint8Array {
  if (key === "sun") {
    const file = [...unzip(body)].find(([name]) => name.endsWith(".asc"))?.[1];
    if (!file) throw new SourceFormatError("the archive contains no grid");
    return file;
  }
  try {
    return gunzipSync(body);
  } catch {
    throw new SourceFormatError("the answer is not a gzip file");
  }
}

function toNumber(text: string | undefined): number {
  const value = text ? Number(text) : NaN;
  if (!Number.isFinite(value)) {
    throw new SourceFormatError("the grid contains text instead of a number");
  }
  return value;
}
