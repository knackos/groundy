// eslint-disable-next-line no-restricted-imports -- starts a fixed command without any input from users
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { SMALL, windFile } from "../../test/climate-fixtures";
import { repeat } from "../../test/points";
import { HTML } from "../../test/regional-fixtures";
import { readWindMonth, windUrl, yearOfWind, type WindMonth } from "./dwd-wind";
import { SourceFormatError } from "./format";

let folder: string;
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "wind-test-"));
});
afterAll(() => {
  rmSync(folder, { recursive: true });
});

const read = (body: Uint8Array, year: number, month: number) => {
  const path = join(folder, "month.nc");
  writeFileSync(path, body);
  return readWindMonth(path, year, month, SMALL.wind);
};
const limits = { ...SMALL.wind, minCells: 9 };

test("knows the file of a month", () => {
  expect(windUrl(2024, 2)).toBe(
    "https://opendata.dwd.de/climate_environment/CDC/grids_germany/hourly/hostrada/wind_speed/sfcWind_1hr_HOSTRADA-v1-0_BE_gn_2024020100-2024022923.nc",
  );
});

test("adds up the hours, the northern row first, and keeps gaps", async () => {
  const month = await read(
    await windFile(672, (hour, row, column) => {
      if (row === 0 && column === 0) return -9999; // never a value
      if (row === 0 && column === 1 && hour === 500) return -9999; // one hour missing
      return row === 2 ? 50 : 30 + (hour % 2) * 2;
    }),
    2025,
    2,
  );
  expect(month).toEqual({
    hours: 672,
    shape: {
      projection: "lcc",
      columns: 4,
      rows: 3,
      x: 4111000,
      y: 2385000,
      cellSize: 1000,
    },
    sums: [
      [33600, 33600, 33600, 33600],
      [20832, 20832, 20832, 20832],
      [null, null, 20832, 20832],
    ],
  });
});

// tsx loads the import as CommonJS, unlike Vitest, and h5wasm can only be loaded as a module.
test("works the way the import command is started", async () => {
  const path = join(folder, "command.nc");
  writeFileSync(path, await windFile(672, () => 30));
  const script = `import("./src/sources/dwd-wind.ts")
    .then((m) => m.readWindMonth(${JSON.stringify(path)}, 2025, 2, ${JSON.stringify(SMALL.wind)}))
    .then((month) => console.log(month.sums[0][0]))`;
  const output = execFileSync(
    process.execPath,
    ["--import", "tsx", "--eval", script],
    { encoding: "utf8" },
  );
  expect(output.trim()).toBe(String(672 * 30));
});

const month = (hours: number, mean: number): WindMonth => ({
  hours,
  shape: {
    projection: "lcc",
    columns: 4,
    rows: 3,
    x: 0,
    y: 0,
    cellSize: 1000,
  },
  sums: Array.from({ length: 3 }, () => repeat(hours * mean, 4)),
});

const twelve = (mean: number) =>
  Array.from({ length: 12 }, () => month(744, mean));

test("months count by their hours, in 0.01 m/s", () => {
  const months = [month(672, 60), ...twelve(30).slice(1)];
  // (672 × 6.0 + 8184 × 3.0) / 8856 = 3.2276
  expect(yearOfWind(months, limits).values[0]).toEqual([323, 323, 323, 323]);
});

test("a gap in one month is a gap in the year", () => {
  const months = twelve(30);
  months[4]!.sums[1]![2] = null;
  const { values } = yearOfWind(months, limits);
  expect(values[1]).toEqual([300, 300, null, 300]);
});

test("refuses an incomplete year, too few cells and impossible values", () => {
  const year = twelve(30);
  expect(() => yearOfWind(year.slice(1), limits)).toThrow(SourceFormatError);
  expect(() => yearOfWind(year, { ...limits, minCells: 13 })).toThrow(
    SourceFormatError,
  );
  expect(() => yearOfWind(twelve(900), limits)).toThrow(SourceFormatError);
});

test("refuses a month with missing hours and a file of another kind", async () => {
  const short = await windFile(671, () => 30);
  await expect(read(short, 2025, 2)).rejects.toThrow(SourceFormatError);
  await expect(read(HTML, 2025, 2)).rejects.toThrow(SourceFormatError);
  const cut = (await windFile(672, () => 30)).slice(0, 2000);
  await expect(read(cut, 2025, 2)).rejects.toThrow(SourceFormatError);
});

// The file still opens, and h5wasm alone would return whatever was in the memory before.
test("refuses a file that is damaged in the middle", async () => {
  const body = await windFile(672, (hour, row) => 30 + ((hour * 7 + row) % 11));
  await expect(read(body, 2025, 2)).resolves.toBeDefined();
  const middle = Math.floor(body.length / 2);
  body.fill(0xff, middle, middle + 500);
  await expect(read(body, 2025, 2)).rejects.toThrow(
    "the wind of 2025-2 is not readable",
  );
});
