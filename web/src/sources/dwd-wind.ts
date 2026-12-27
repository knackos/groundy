import type { Dataset, File } from "h5wasm/node";
import type { Grid, GridShape } from "@/domain/grid";
import {
  checkClimateGrid,
  CLIMATE_LIMITS,
  DWD_GRIDS,
  type GridLimits,
} from "./dwd-grid";
import { SourceFormatError } from "./format";

const CELL_SIZE = 1000;
const HOURS_AT_ONCE = 24;

/** Sums over all hours of a month, in 0.1 m/s. `null` if a cell lacks any hour. */
export type WindMonth = {
  hours: number;
  shape: GridShape;
  sums: (number | null)[][];
};

const daysIn = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Hourly wind 10 m above the ground (HOSTRADA), about 200 MB for a month. */
export function windUrl(year: number, month: number): string {
  const start = `${year}${String(month).padStart(2, "0")}`;
  return `${DWD_GRIDS}/hourly/hostrada/wind_speed/sfcWind_1hr_HOSTRADA-v1-0_BE_gn_${start}0100-${start}${daysIn(year, month)}23.nc`;
}

/** Reads a NetCDF-4 file, which is an HDF5 file, a day at a time. */
export async function readWindMonth(
  path: string,
  year: number,
  month: number,
  { columns, rows }: GridLimits = CLIMATE_LIMITS.wind,
): Promise<WindMonth> {
  // Not at the top: tsx loads this file as CommonJS, and the package is a module only.
  const h5wasm = await import("h5wasm/node");
  const hdf5 = await h5wasm.ready;
  // Without it a failed read returns whatever was in the memory before.
  hdf5.activate_throwing_error_handler();
  let file: File | undefined;
  try {
    file = new h5wasm.File(path, "r");
    const wind = dataset(file, "sfcWind");
    const hours = daysIn(year, month) * 24;
    if (wind.shape?.join() !== [hours, rows, columns].join()) {
      throw new SourceFormatError(
        `the wind of ${year}-${month} has the size ${wind.shape?.join(" × ")}`,
      );
    }
    const shape: GridShape = {
      projection: "lcc",
      columns,
      rows,
      x: corner(dataset(file, "X")),
      y: corner(dataset(file, "Y")),
      cellSize: CELL_SIZE,
    };
    return { hours, shape, sums: addUp(wind, hours, shape) };
  } catch (error) {
    if (error instanceof SourceFormatError) throw error;
    throw new SourceFormatError(`the wind of ${year}-${month} is not readable`);
  } finally {
    file?.close();
  }
}

function dataset(file: File, name: string): Dataset {
  const found = file.get(name);
  if (!found || !("slice" in found)) {
    throw new SourceFormatError(`${name} is missing in the wind file`);
  }
  return found;
}

/** The file names the centres of the cells, which must be 1 km apart and in rising order. */
function corner(axis: Dataset): number {
  const centres = Array.from(axis.value as ArrayLike<number>);
  const [first] = centres;
  if (
    first === undefined ||
    centres.some((centre, i) => centre !== first + i * CELL_SIZE)
  ) {
    throw new SourceFormatError("the cells of the wind file are irregular");
  }
  return first - CELL_SIZE / 2;
}

function addUp(
  wind: Dataset,
  hours: number,
  { columns, rows }: GridShape,
): WindMonth["sums"] {
  const cells = columns * rows;
  const sums = new Float64Array(cells);
  for (let hour = 0; hour < hours; hour += HOURS_AT_ONCE) {
    const part = wind.slice([
      [hour, Math.min(hour + HOURS_AT_ONCE, hours)],
      [],
      [],
    ]);
    if (!(part instanceof Int32Array)) {
      throw new SourceFormatError("the wind file has another type of numbers");
    }
    // Half a billion numbers a month: iterators and % would take several times as long.
    for (let start = 0; start < part.length; start += cells) {
      for (let cell = 0; cell < cells; cell++) {
        const value = part[start + cell]!;
        // Gaps are -9999. One of them makes the whole sum unusable.
        sums[cell]! += value < 0 ? NaN : value;
      }
    }
  }
  // The file starts in the south.
  return Array.from({ length: rows }, (_, row) =>
    Array.from(
      sums.subarray((rows - 1 - row) * columns, (rows - row) * columns),
      (sum) => (Number.isNaN(sum) ? null : sum),
    ),
  );
}

/** The mean of twelve months in 0.01 m/s. Every hour counts the same. */
export function yearOfWind(
  months: WindMonth[],
  limits: GridLimits = CLIMATE_LIMITS.wind,
): Grid {
  const [first] = months;
  if (!first || months.length !== 12) {
    throw new SourceFormatError(`${months.length} months are not a year`);
  }
  const { x, y } = first.shape;
  if (months.some(({ shape }) => shape.x !== x || shape.y !== y)) {
    throw new SourceFormatError("the months of wind have different grids");
  }
  const hours = months.reduce((sum, month) => sum + month.hours, 0);
  const values = first.sums.map((cells, row) =>
    cells.map((_, column) => {
      let sum = 0;
      for (const { sums } of months) {
        const value = sums[row]?.[column] ?? null;
        if (value === null) return null;
        sum += value;
      }
      return Math.round((sum * 10) / hours);
    }),
  );
  return checkClimateGrid({ ...first.shape, values }, "wind", limits);
}
