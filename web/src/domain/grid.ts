import type { GridPoint, Projection } from "./projection";

/** Square cells. `x` and `y` are the lower left corner of the whole grid. */
export type GridShape = {
  projection: Projection;
  columns: number;
  rows: number;
  x: number;
  y: number;
  cellSize: number;
};
/** The first row is the northernmost. `null`: no value. */
export type Grid = GridShape & { values: (number | null)[][] };
export type Cell = { row: number; column: number };

/** Counted from 0. `null` outside the grid. */
export function cellOf(shape: GridShape, at: GridPoint): Cell | null {
  const column = Math.floor((at.x - shape.x) / shape.cellSize);
  const row = shape.rows - 1 - Math.floor((at.y - shape.y) / shape.cellSize);
  return column >= 0 && column < shape.columns && row >= 0 && row < shape.rows
    ? { row, column }
    : null;
}

/** The cells whose centre is at most `metres` away, the closest first. */
export function cellsNear(
  shape: GridShape,
  at: GridPoint,
  metres: number,
): (Cell & { metres: number })[] {
  const { cellSize } = shape;
  const reach = Math.ceil(metres / cellSize);
  const steps = Array.from({ length: 2 * reach + 1 }, (_, i) => i - reach);
  return steps
    .flatMap((dy) =>
      steps.flatMap((dx) => {
        const x = Math.floor((at.x - shape.x) / cellSize) + dx + 0.5;
        const y = Math.floor((at.y - shape.y) / cellSize) + dy + 0.5;
        const centre = { x: shape.x + x * cellSize, y: shape.y + y * cellSize };
        const cell = cellOf(shape, centre);
        const away = Math.hypot(centre.x - at.x, centre.y - at.y);
        return cell && away <= metres ? [{ ...cell, metres: away }] : [];
      }),
    )
    .sort((a, b) => a.metres - b.metres);
}

/** The mean of several years, without a value where one of the years has none. */
export function meanOf(years: Grid[]): Grid {
  const [first] = years;
  if (!first) throw new Error("no grids to average");
  const shape = shapeOf(first);
  if (years.some((year) => shapeOf(year) !== shape)) {
    throw new Error("the grids have different shapes");
  }
  return {
    ...first,
    values: first.values.map((cells, row) =>
      cells.map((_, column) => {
        let sum = 0;
        for (const { values } of years) {
          const value = values[row]?.[column] ?? null;
          if (value === null) return null;
          sum += value;
        }
        return sum / years.length;
      }),
    ),
  };
}

const shapeOf = ({ projection, columns, rows, x, y, cellSize }: GridShape) =>
  [projection, columns, rows, x, y, cellSize].join();

/** Of all cells with a value. */
export function averageOf({ values }: Grid): number {
  let sum = 0;
  let count = 0;
  for (const cells of values) {
    for (const value of cells) {
      if (value === null) continue;
      sum += value;
      count++;
    }
  }
  return sum / count;
}
