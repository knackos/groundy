import type { Pool, PoolClient } from "pg";
import type { LatLon } from "@/domain/geo";
import {
  averageOf,
  cellOf,
  cellsNear,
  meanOf,
  type Grid,
  type GridShape,
} from "@/domain/grid";
import { project, type Projection } from "@/domain/projection";
import type { Climate, ClimateValue } from "@/read/location-reader";
import { CLIMATE_KEYS, type ClimateKey } from "@/sources/dwd-grid";
import { inTransaction } from "./transaction";

/** Cells hold whole numbers. So many of them make one unit of display. */
const PER_UNIT: Record<ClimateKey, number> = {
  sun: 1,
  precipitation: 1,
  wind: 100,
};
/** The wind grid ends a little before the coast, for example in the centre of Kiel. */
const REACH_METRES = 1500;

type GridRow = {
  key: ClimateKey;
  projection: Projection;
  column_count: number;
  row_count: number;
  x: number;
  y: number;
  cell_size: number;
};
const GRID_COLUMNS =
  "g.key, g.projection, g.column_count, g.row_count, g.x, g.y, g.cell_size";

const toShape = (row: GridRow): GridShape => ({
  projection: row.projection,
  columns: row.column_count,
  rows: row.row_count,
  x: row.x,
  y: row.y,
  cellSize: row.cell_size,
});

export async function storedYears(
  client: PoolClient,
  key: ClimateKey,
): Promise<number[]> {
  const { rows } = await client.query<{ year: number }>(
    "select distinct year from market.climate_year where grid_key = $1 order by year",
    [key],
  );
  return rows.map(({ year }) => year);
}

/** Stores the grid of a year, instead of an earlier version of it. */
export async function saveYear(
  client: PoolClient,
  key: ClimateKey,
  year: number,
  grid: Grid,
): Promise<void> {
  await inTransaction(client, async () => {
    const shape = [
      grid.projection,
      grid.columns,
      grid.rows,
      grid.x,
      grid.y,
      grid.cellSize,
    ];
    await client.query(
      `insert into market.climate_grid
         (key, source_id, projection, column_count, row_count, x, y, cell_size)
       select $1, id, $2, $3, $4, $5, $6, $7 from market.source where key = 'dwd'
       on conflict (key) do nothing`,
      [key, ...shape],
    );
    const { rowCount } = await client.query(
      `select 1 from market.climate_grid
       where key = $1 and projection = $2 and column_count = $3 and row_count = $4
         and x = $5 and y = $6 and cell_size = $7`,
      [key, ...shape],
    );
    if (rowCount !== 1) {
      throw new Error(`${key} ${year} has another shape than the stored years`);
    }
    await client.query(
      "delete from market.climate_year where grid_key = $1 and year = $2",
      [key, year],
    );
    await client.query(
      `insert into market.climate_year (grid_key, year, row_number, cells)
       select $1, $2, number - 1, cells::smallint[]
       from unnest($3::text[]) with ordinality as line (cells, number)`,
      [key, year, toArrays(grid)],
    );
  });
}

/**
 * Shows the mean of these years to visitors from now on. Changes nothing unless all of them are
 * there. Earlier years are removed.
 */
export async function publishClimate(
  client: PoolClient,
  period: { from: number; to: number },
): Promise<void> {
  await inTransaction(client, async () => {
    for (const key of CLIMATE_KEYS) {
      const mean = await meanOfYears(client, key, period);
      await client.query(
        "delete from market.climate_period where grid_key = $1",
        [key],
      );
      await client.query(
        `insert into market.climate_period (grid_key, first_year, last_year, average)
         values ($1, $2, $3, $4)`,
        [key, period.from, period.to, averageOf(mean)],
      );
      await client.query(
        `insert into market.climate_mean (grid_key, row_number, cells)
         select $1, number - 1, cells::smallint[]
         from unnest($2::text[]) with ordinality as line (cells, number)`,
        [key, toArrays(mean)],
      );
      await client.query(
        "delete from market.climate_year where grid_key = $1 and year < $2",
        [key, period.from],
      );
    }
  });
}

async function meanOfYears(
  client: PoolClient,
  key: ClimateKey,
  { from, to }: { from: number; to: number },
): Promise<Grid> {
  const { rows: grids } = await client.query<GridRow>(
    `select ${GRID_COLUMNS} from market.climate_grid g where g.key = $1`,
    [key],
  );
  const years: Grid[] = [];
  for (let year = from; year <= to; year++) {
    const { rows } = await client.query<{ cells: (number | null)[] }>(
      `select cells from market.climate_year
       where grid_key = $1 and year = $2 order by row_number`,
      [key, year],
    );
    if (!grids[0] || rows.length === 0) {
      throw new Error(`${key} ${year} is missing`);
    }
    years.push({
      ...toShape(grids[0]),
      values: rows.map(({ cells }) => cells),
    });
  }
  return meanOf(years);
}

/** One PostgreSQL array per row. */
const toArrays = ({ values }: Grid): string[] =>
  values.map(
    (cells) =>
      `{${cells.map((value) => (value === null ? "NULL" : Math.round(value))).join()}}`,
  );

/** Works with the restricted role `groundy_read`. */
export async function readClimate(pool: Pool, point: LatLon): Promise<Climate> {
  const { rows } = await pool.query<
    GridRow & { first_year: number; last_year: number; average: number }
  >(
    `select ${GRID_COLUMNS}, p.first_year, p.last_year, p.average
     from market.climate_grid g join market.climate_period p on p.grid_key = g.key`,
  );
  const values = await Promise.all(
    rows.map(async (row): Promise<[ClimateKey, ClimateValue]> => {
      const { value, metresAway } = await readCell(pool, row, point);
      const perUnit = PER_UNIT[row.key];
      return [
        row.key,
        {
          value: value === null ? null : value / perUnit,
          average: row.average / perUnit,
          from: row.first_year,
          to: row.last_year,
          ...(metresAway !== undefined && { metresAway }),
        },
      ];
    }),
  );
  return Object.fromEntries(values);
}

/** The cell of the point or, if it has no value, the closest one that has. */
async function readCell(
  pool: Pool,
  grid: GridRow,
  point: LatLon,
): Promise<{ value: number | null; metresAway?: number }> {
  const shape = toShape(grid);
  const at = project(point, shape.projection);
  const cells = cellsNear(shape, at, REACH_METRES);
  const { rows } = await pool.query<{ value: number; position: number }>(
    `select m.cells[c.column_number + 1] as value, c.position::integer
     from unnest($2::integer[], $3::integer[]) with ordinality
       as c (row_number, column_number, position)
     join market.climate_mean m on m.grid_key = $1 and m.row_number = c.row_number
     where m.cells[c.column_number + 1] is not null
     order by c.position limit 1`,
    [grid.key, cells.map(({ row }) => row), cells.map(({ column }) => column)],
  );
  const [found] = rows;
  const cell = found && cells[found.position - 1];
  if (!cell) return { value: null };
  const own = cellOf(shape, at);
  return own?.row === cell.row && own.column === cell.column
    ? { value: found.value }
    : {
        value: found.value,
        metresAway: Math.round(cell.metres / 100) * 100,
      };
}
