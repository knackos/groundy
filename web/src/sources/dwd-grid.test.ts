import { gzipSync, strToU8 } from "fflate";
import { describe, expect, test } from "vitest";
import {
  fill,
  precipitationGzip,
  SMALL,
  sunText,
  sunZip,
} from "../../test/climate-fixtures";
import { HTML } from "../../test/regional-fixtures";
import { gridUrl, parseClimateGrid } from "./dwd-grid";
import { SourceFormatError } from "./format";

const parse = (body: Uint8Array, key: "sun" | "precipitation") =>
  parseClimateGrid(body, key, SMALL[key]);

test("knows the files of a year", () => {
  const base =
    "https://opendata.dwd.de/climate_environment/CDC/grids_germany/annual";
  expect(gridUrl("sun", 2025)).toBe(
    `${base}/radiation_global/grids_germany_annual_radiation_global_2025.zip`,
  );
  expect(gridUrl("precipitation", 2025)).toBe(
    `${base}/precipitation/grids_germany_annual_precipitation_202517.asc.gz`,
  );
});

test("reads sun, with text before the grid, gaps and decimals", () => {
  const rows = fill(1100);
  rows[0] = [1200.72, -999, 1100, 1100];
  expect(parse(sunZip(rows), "sun")).toEqual({
    projection: "gk3",
    columns: 4,
    rows: 3,
    x: 3689000,
    y: 5335000,
    cellSize: 1000,
    values: [
      [1201, null, 1100, 1100],
      [1100, 1100, 1100, 1100],
      [1100, 1100, 1100, 1100],
    ],
  });
});

test("reads precipitation, with names in lower case", () => {
  const grid = parse(precipitationGzip(fill(800)), "precipitation");
  expect(grid).toMatchObject({ x: 3689100.5, y: 5335000.6 });
  expect(grid.values.flat()).toEqual(Array(12).fill(800));
});

describe("refuses", () => {
  const sun = (change: (text: string) => string) =>
    gzipSync(strToU8(change(sunText(fill(800)).replace(/^[^]*?\]\r\nN/, "N"))));
  test("nothing in the unchanged file", () => {
    expect(() => parse(sun(String), "precipitation")).not.toThrow();
  });
  test.each([
    ["a missing field", sun((text) => text.replace("CELLSIZE 1000\r\n", ""))],
    ["another number of columns", sun((t) => t.replace("NCOLS 4", "NCOLS 5"))],
    ["a missing row", precipitationGzip(fill(800).slice(1))],
    [
      "a short row",
      precipitationGzip([[800, 800, 800], ...fill(800).slice(1)]),
    ],
    [
      "too few cells",
      precipitationGzip([[-999, -999, -999, 800], ...fill(800).slice(1)]),
    ],
    [
      "an impossible value",
      precipitationGzip([[9000, 800, 800, 800], ...fill(800).slice(1)]),
    ],
    [
      "text as a value",
      precipitationGzip([["x", 800, 800, 800], ...fill(800).slice(1)]),
    ],
    ["a web page", HTML],
  ])("%s", (_, body) => {
    expect(() => parse(body, "precipitation")).toThrow(SourceFormatError);
  });
  test("a web page instead of an archive", () => {
    expect(() => parse(HTML, "sun")).toThrow(SourceFormatError);
  });
});
