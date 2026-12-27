import type { PoolClient } from "pg";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import type { Grid } from "@/domain/grid";
import type { ClimateKey } from "@/sources/dwd-grid";
import { repeat } from "../../test/points";
import { startTestDatabase } from "../../test/postgres";
import {
  publishClimate,
  readClimate,
  saveYear,
  storedYears,
} from "./climate-store";

const MUNICH = { lat: 48.1402, lon: 11.56 };
const KEYS = ["sun", "precipitation", "wind"] as const;
const PERIOD = { from: 2016, to: 2025 };

let db: Awaited<ReturnType<typeof startTestDatabase>>;
let client: PoolClient;

beforeAll(async () => {
  db = await startTestDatabase();
  client = await db.admin.connect();
}, 180_000);
afterAll(async () => {
  client?.release();
  await db?.stop();
});
beforeEach(async () => {
  await client.query("truncate market.climate_grid cascade");
});

/** 4 × 3 cells with Munich in row 1, column 1. */
const grid = (key: ClimateKey, value: number, own: number | null = value) => {
  const values: Grid["values"] = Array.from({ length: 3 }, () =>
    repeat(value, 4),
  );
  values[1]![1] = own;
  const corner =
    key === "wind"
      ? { projection: "lcc" as const, x: 4111000, y: 2385000 }
      : { projection: "gk3" as const, x: 3689000, y: 5335000 };
  return { ...corner, columns: 4, rows: 3, cellSize: 1000, values };
};

async function saveYears(
  from: number,
  to: number,
  grids: (key: ClimateKey, year: number) => Grid,
) {
  for (const key of KEYS) {
    for (let year = from; year <= to; year++) {
      await saveYear(client, key, year, grids(key, year));
    }
  }
}

test("without data there is no value, which is not an error", async () => {
  expect(await readClimate(db.reader, MUNICH)).toEqual({});
});

test("the web app reads the mean of the years in the units of display", async () => {
  await saveYears(2016, 2025, (key, year) =>
    // 2016 to 2025 minus 2020: -4 to 5, 0.5 on average
    grid(key, 1000, (key === "wind" ? 200 : 1100) + (year - 2020) * 10),
  );
  await publishClimate(client, PERIOD);
  const climate = await readClimate(db.reader, MUNICH);
  expect(climate.sun).toEqual({ value: 1105, average: 1008.75, ...PERIOD });
  expect(climate.precipitation?.value).toBe(1105);
  expect(climate.wind).toEqual({
    value: 2.05,
    average: (11 * 1000 + 205) / 1200,
    ...PERIOD,
  });
});

test("a gap takes the closest cell and says how far away it is", async () => {
  await saveYears(2016, 2025, (key) => grid(key, 1000, null));
  await publishClimate(client, PERIOD);
  // Munich lies 592 m east and 749 m north of the corner of its cell.
  expect((await readClimate(db.reader, MUNICH)).sun).toEqual({
    value: 1000,
    average: 1000,
    ...PERIOD,
    metresAway: 800,
  });
});

test("farther than 1.5 km from every cell there is no value", async () => {
  await saveYears(2016, 2025, (key) => grid(key, 1000));
  await publishClimate(client, PERIOD);
  const { sun } = await readClimate(db.reader, { lat: 50, lon: 10 });
  expect(sun).toEqual({ value: null, average: 1000, ...PERIOD });
});

test("nothing is published unless every year is there", async () => {
  await saveYears(2015, 2024, (key) => grid(key, 1000));
  await publishClimate(client, { from: 2015, to: 2024 });
  await saveYear(client, "sun", 2025, grid("sun", 1500));
  await expect(publishClimate(client, PERIOD)).rejects.toThrow(
    /precipitation 2025/,
  );
  const { sun } = await readClimate(db.reader, MUNICH);
  expect(sun).toEqual({ value: 1000, average: 1000, from: 2015, to: 2024 });
  expect(await storedYears(client, "precipitation")).toContain(2015);
});

test("publishing removes the years before the period", async () => {
  await saveYears(2015, 2025, (key) => grid(key, 1000));
  await publishClimate(client, PERIOD);
  expect(await storedYears(client, "wind")).toEqual([
    2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025,
  ]);
});

test("a year can be saved again, but not with another shape", async () => {
  await saveYear(client, "sun", 2025, grid("sun", 1000));
  await saveYear(client, "sun", 2025, grid("sun", 1200));
  expect(await storedYears(client, "sun")).toEqual([2025]);
  await expect(
    saveYear(client, "sun", 2024, { ...grid("sun", 1000), x: 1 }),
  ).rejects.toThrow(/shape/);
});

test("the web app cannot change the climate", async () => {
  await expect(
    db.reader.query("delete from market.climate_mean"),
  ).rejects.toThrow(/permission denied/);
});
