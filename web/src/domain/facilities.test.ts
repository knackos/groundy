import { expect, test } from "vitest";
import {
  facilitiesAround,
  FACILITY_KINDS,
  type FacilityKind,
  type MapObject,
} from "./facilities";
import type { LatLon, Shape } from "./geo";

const p: LatLon = { lat: 50, lon: 10 };
const north = (metres: number): LatLon => ({
  lat: 50 + metres / 111_195,
  lon: 10,
});
const at = (kind: FacilityKind, metres: number, name?: string): MapObject => ({
  kind,
  name,
  shape: { type: "point", at: north(metres) },
});
const around = (half: number): Shape => ({
  type: "area",
  outer: [
    [
      { lat: 50 - half, lon: 10 - half },
      { lat: 50 - half, lon: 10 + half },
      { lat: 50 + half, lon: 10 + half },
      { lat: 50 + half, lon: 10 - half },
      { lat: 50 - half, lon: 10 - half },
    ],
  ],
  inner: [],
});
const list = (objects: MapObject[], exact = true) =>
  facilitiesAround(p, objects, { exact });

test("sorts by distance and rounds to 10 m", () => {
  const { found } = list([
    at("fuel", 244),
    at("railway", 124),
    at("mall", 287),
  ]);
  expect(found.map(({ kind, metres }) => [kind, metres])).toEqual([
    ["railway", 120],
    ["fuel", 240],
    ["mall", 290],
  ]);
});

test("leaves out what is more than 300 m away", () => {
  const { found, missing } = list([at("fuel", 301), at("mall", 299)]);
  expect(found.map(({ kind }) => kind)).toEqual(["mall"]);
  expect(missing).toContain("fuel");
});

test("counts facilities and keeps where the further ones are", () => {
  const { found } = list([at("fuel", 280, "B"), at("fuel", 200, "A")]);
  expect(found).toHaveLength(1);
  expect(found[0]).toMatchObject({ metres: 200, name: "A", count: 2 });
  expect(found[0]?.others).toHaveLength(1);
  expect(found[0]?.others[0]?.lat).toBeCloseTo(north(280).lat, 6);
});

test.each(["railway", "motorway", "main_road"] as const)(
  "does not count the pieces of a %s",
  (kind) => {
    const { found } = list([at(kind, 300), at(kind, 100), at(kind, 200)]);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ metres: 100, count: null, others: [] });
  },
);

test("the building at the address is no neighbour, if the address is exact", () => {
  const building: MapObject = {
    kind: "large_building",
    floors: 9,
    shape: around(0.001),
  };
  expect(list([building], true)).toMatchObject({
    found: [],
    own: [{ kind: "large_building", floors: 9 }],
  });
  const loose = list([building], false);
  expect(loose.own).toEqual([]);
  expect(loose.found[0]).toMatchObject({ metres: 0, count: 1, floors: 9 });
});

test("without a further one, the kind of the own building is not found around", () => {
  const { missing } = list([{ kind: "mall", shape: around(0.001) }]);
  expect(missing).toContain("mall");
});

test("a petrol station around the point stays in the list", () => {
  const { found, own } = list([{ kind: "fuel", shape: around(0.001) }]);
  expect(own).toEqual([]);
  expect(found[0]).toMatchObject({ kind: "fuel", metres: 0 });
});

test("a point inside an area of the same kind is the same facility", () => {
  const mall: MapObject = { kind: "mall", shape: around(0.001) };
  expect(list([mall, at("mall", 50)], false).found[0]?.count).toBe(1);
  expect(list([mall, at("mall", 50)], true).found).toEqual([]);
  expect(list([mall, at("mall", 280)], false).found[0]?.count).toBe(2);
});

test("names every kind that was not found", () => {
  expect(list([])).toEqual({
    found: [],
    missing: [...FACILITY_KINDS],
    own: [],
  });
});
