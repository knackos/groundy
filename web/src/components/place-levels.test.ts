import { expect, test } from "vitest";
import type { SeriesView } from "@/read/market-reader";
import type { Place, RegionView } from "@/read/region";
import { placeLevels, placeRows } from "./place-levels";

const region = (key: string, level: RegionView["level"]): RegionView => ({
  key,
  level,
  name: key,
});
const place = (key: string): Place => ({
  municipality: region(key, "municipality"),
  district: region(key.slice(0, 5), "district"),
  state: region(key.slice(0, 2), "state"),
  country: region("DE", "country"),
});
const summary = (key: string) =>
  placeLevels(place(key)).map(({ label, keys }) => [label, ...keys]);

test("a municipality in a district has four levels", () => {
  expect(summary("09184112")).toEqual([
    ["municipality", "09184112"],
    ["district", "09184"],
    ["state", "09"],
    ["country", "DE"],
  ]);
});

test("a city that is its own district stands for both", () => {
  expect(summary("01002000")).toEqual([
    ["city", "01002000", "01002"],
    ["state", "01"],
    ["country", "DE"],
  ]);
});

test("Berlin and Hamburg stand for all three", () => {
  expect(summary("11000000")).toEqual([
    ["cityState", "11000000", "11000", "11"],
    ["country", "DE"],
  ]);
});

const view = (key: string) => ({ region: { key } }) as SeriesView;
const chosen = (key: string, available: string[]) =>
  placeRows(
    placeLevels(place(key)),
    new Map(available.map((region) => [region, view(region)])),
  ).map(({ series }) => series?.region.key ?? null);

test("each level shows its own values or none", () => {
  expect(chosen("09184112", ["09184", "09", "DE"])).toEqual([
    null,
    "09184",
    "09",
    "DE",
  ]);
});

test("a city uses the values of its district where it has none itself", () => {
  expect(chosen("01002000", ["01002", "01"])).toEqual(["01002", "01", null]);
  expect(chosen("01002000", ["01002000", "01002"])[0]).toBe("01002000");
});
