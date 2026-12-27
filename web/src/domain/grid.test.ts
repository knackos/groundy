import { expect, test } from "vitest";
import {
  averageOf,
  cellOf,
  cellsNear,
  meanOf,
  type Grid,
  type GridShape,
} from "./grid";
import { project } from "./projection";

const munich = { lat: 48.1402, lon: 11.56 };
const precipitation: GridShape = {
  projection: "gk3",
  columns: 654,
  rows: 866,
  x: 3280414.711633467,
  y: 5237500.62890625,
  cellSize: 1000,
};
const wind: GridShape = {
  projection: "lcc",
  columns: 720,
  rows: 938,
  x: 3670000,
  y: 2242000,
  cellSize: 1000,
};
const small: GridShape = {
  projection: "lcc",
  columns: 3,
  rows: 2,
  x: 100,
  y: 200,
  cellSize: 10,
};
const grid = (values: Grid["values"]): Grid => ({ ...small, values });

test("finds the cell of a point, counting rows from the north", () => {
  expect(cellOf(precipitation, project(munich, "gk3"))).toEqual({
    row: 766,
    column: 410,
  });
  expect(cellOf(wind, project(munich, "lcc"))).toEqual({
    row: 793,
    column: 442,
  });
  expect(cellOf(small, { x: 101, y: 219 })).toEqual({ row: 0, column: 0 });
  expect(cellOf(small, { x: 129, y: 201 })).toEqual({ row: 1, column: 2 });
});

test.each([
  ["west", { x: 99, y: 210 }],
  ["east", { x: 131, y: 210 }],
  ["south", { x: 110, y: 199 }],
  ["north", { x: 110, y: 221 }],
])("there is no cell one metre outside in the %s", (_, at) => {
  expect(cellOf(small, at)).toBeNull();
});

test("lists the cells around a point by the distance of their centres", () => {
  const cells = cellsNear(small, { x: 106, y: 206 }, 11);
  expect(cells.map(({ row, column }) => [row, column])).toEqual([
    [1, 0],
    [1, 1],
    [0, 0],
  ]);
  expect(cells[0]?.metres).toBeCloseTo(Math.SQRT2);
  expect(cells[1]?.metres).toBeCloseTo(Math.hypot(9, 1));
});

test("the mean needs a value in every year", () => {
  const mean = meanOf([
    grid([
      [1, 5, null],
      [0, 0, 0],
    ]),
    grid([
      [2, null, null],
      [0, 0, 0],
    ]),
    grid([
      [6, 5, 5],
      [0, 0, 0],
    ]),
  ]);
  expect(mean).toEqual(
    grid([
      [3, null, null],
      [0, 0, 0],
    ]),
  );
});

test("grids of different shapes have no mean", () => {
  const values = [
    [1, 1, 1],
    [1, 1, 1],
  ];
  expect(() => meanOf([grid(values), { ...grid(values), x: 101 }])).toThrow();
  expect(() => meanOf([])).toThrow();
});

test("the average leaves out cells without a value", () => {
  expect(
    averageOf(
      grid([
        [1, null, 3],
        [null, null, 8],
      ]),
    ),
  ).toBe(4);
});
