import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { nearestPoint } from "@/domain/geo";
import { parseSurroundings, surroundingsQuery } from "./overpass";

const recorded = (name: string) =>
  readFileSync(
    new URL(
      `../../test/fixtures/location/overpass-${name}.json`,
      import.meta.url,
    ),
    "utf8",
  );
const answer = (elements: unknown[], remark?: string) =>
  JSON.stringify({ version: 0.6, elements, remark });
const at = (lat: number, lon: number) => ({ lat, lon });
const SQUARE = [at(50, 10), at(50, 11), at(51, 11), at(51, 10), at(50, 10)];
const HOLE = [
  at(50.4, 10.4),
  at(50.4, 10.6),
  at(50.6, 10.6),
  at(50.6, 10.4),
  at(50.4, 10.4),
];
const way = (tags: Record<string, string>, geometry: unknown = SQUARE) => ({
  type: "way",
  id: 1,
  geometry,
  tags,
});
const objects = (...elements: unknown[]) =>
  parseSurroundings(answer(elements)).objects;
const kinds = (tags: Record<string, string>) =>
  objects(way(tags)).map(({ kind }) => kind);

test("asks for the town and everything within 500 m", () => {
  const query = surroundingsQuery({ lat: 48.1402, lon: 11.56 });
  expect(query).toContain("[out:json][timeout:8];");
  expect(query).toContain("is_in(48.140200,11.560000)->.a;");
  expect(query).toContain("nwr(around:500,48.140200,11.560000)[amenity=fuel]");
  // Without the members, buildings with a courtyard would go missing unnoticed.
  expect(query).toMatch(/rel\.found;\nout geom;$/);
});

test("finds the key of the town, also of a city state", () => {
  expect(parseSurroundings(recorded("munich")).townKey).toBe("09162000");
  expect(parseSurroundings(recorded("berlin")).townKey).toBe("11000000");
});

test("takes the most precise key with 8 digits", () => {
  const area = (admin_level: string, key: string) => ({
    type: "area",
    id: 1,
    tags: { admin_level, "de:amtlicher_gemeindeschluessel": key },
  });
  const body = answer([
    area("4", "01"),
    area("6", "01002000"),
    area("8", "01057001"),
    area("7", "010575747"),
  ]);
  expect(parseSurroundings(body).townKey).toBe("01057001");
});

test("a point whose town is not known is still in Germany", () => {
  const area = (admin_level: string, key: string) => ({
    type: "area",
    id: 1,
    tags: { admin_level, "de:amtlicher_gemeindeschluessel": key },
  });
  const body = answer([area("4", "01"), area("6", "01053")]);
  expect(parseSurroundings(body).townKey).toBe("01053");
});

test("reads every kind from real answers", () => {
  const munich = parseSurroundings(recorded("munich")).objects;
  const station = munich.find(({ kind }) => kind === "fuel");
  expect(station).toMatchObject({ name: "Agip", shape: { type: "point" } });
  const count = (kind: string) => munich.filter((o) => o.kind === kind).length;
  // Of nine pieces of railway, only the three of the main station are above ground.
  expect(count("railway")).toBe(3);
  expect(count("mall")).toBe(4);
  expect(count("large_building")).toBe(6);
  const berlin = parseSurroundings(recorded("berlin")).objects;
  expect(berlin.map(({ name }) => name)).toContain("Reichstagsgebäude");
  expect(berlin).toContainEqual(
    expect.objectContaining({ kind: "main_road", name: "B 2" }),
  );
});

test.each([
  [{ railway: "rail" }, ["railway"]],
  [{ railway: "rail", tunnel: "yes" }, []],
  [{ railway: "rail", tunnel: "no" }, ["railway"]],
  [{ railway: "subway", tunnel: "building_passage" }, ["railway"]],
  [{ railway: "rail", service: "siding" }, []],
  [{ railway: "rail", usage: "industrial" }, []],
  [{ railway: "rail", usage: "military" }, []],
  [{ railway: "rail", usage: "branch" }, ["railway"]],
  [{ railway: "tram" }, []],
  [{ highway: "motorway" }, ["motorway"]],
  [{ highway: "trunk", motorroad: "yes" }, ["motorway"]],
  [{ highway: "trunk" }, ["main_road"]],
  [{ highway: "primary" }, ["main_road"]],
  [{ highway: "primary", tunnel: "yes" }, []],
  [{ highway: "secondary" }, []],
  [{ amenity: "charging_station" }, []],
  [{ building: "yes", "building:levels": "8" }, ["large_building"]],
  [{ building: "yes", "building:levels": "7" }, []],
  [{ building: "yes", "building:levels": "7", height: "30" }, []],
  [{ building: "yes", height: "28.16" }, ["large_building"]],
  [{ building: "yes", height: "30 m" }, ["large_building"]],
  [{ building: "yes", height: "21" }, []],
  [{ building: "yes", height: "hoch" }, []],
  [
    { building: "yes", shop: "mall", "building:levels": "9" },
    ["mall", "large_building"],
  ],
])("%j counts as %j", (tags, expected) => {
  expect(kinds(tags)).toEqual(expected);
});

test("roads go by their number, railways have no name", () => {
  expect(
    objects(way({ highway: "primary", ref: "B 76", name: "Ring" }))[0]?.name,
  ).toBe("B 76");
  expect(objects(way({ highway: "primary", name: "Ring" }))[0]?.name).toBe(
    "Ring",
  );
  expect(objects(way({ railway: "rail", name: "5503" }))[0]).not.toHaveProperty(
    "name",
  );
});

test("a road with several numbers shows them all", () => {
  expect(objects(way({ highway: "primary", ref: "B 2;B 5" }))[0]?.name).toBe(
    "B 2 / B 5",
  );
});

test("keeps the number of floors", () => {
  expect(
    objects(way({ building: "yes", "building:levels": "9" }))[0]?.floors,
  ).toBe(9);
});

test("closed ways are areas, but a circular railway is a line", () => {
  expect(objects(way({ shop: "mall" }))[0]?.shape.type).toBe("area");
  expect(objects(way({ railway: "rail" }))[0]?.shape.type).toBe("line");
  expect(
    objects(way({ shop: "mall" }, SQUARE.slice(0, 3)))[0]?.shape.type,
  ).toBe("line");
});

test("joins the parts of a relation to rings and keeps its courtyard", () => {
  const [building] = objects({
    type: "relation",
    id: 1,
    tags: { building: "yes", "building:levels": "9" },
    members: [
      { type: "way", role: "outer", geometry: SQUARE.slice(0, 3) },
      { type: "way", role: "outer", geometry: SQUARE.slice(2).toReversed() },
      { type: "way", role: "inner", geometry: HOLE },
      { type: "node", role: "entrance" },
    ],
  });
  expect(building?.shape).toEqual({
    type: "area",
    outer: [SQUARE],
    inner: [HOLE],
  });
  expect(
    building && nearestPoint(at(50.5, 10.5), building.shape).metres,
  ).toBeGreaterThan(1000);
});

test("leaves out objects without a position", () => {
  expect(
    objects(
      { type: "way", id: 1, tags: { shop: "mall" } },
      way({ shop: "mall" }, [null, null]),
      { type: "relation", id: 2, tags: { shop: "mall" }, members: [] },
      { type: "node", id: 3, tags: { shop: "mall" } },
    ),
  ).toEqual([]);
});

test("the North Sea has neither town nor facilities", () => {
  expect(parseSurroundings(answer([]))).toEqual({ townKey: null, objects: [] });
});

test.each([
  ["a web page", "<html>Error at 48.1402</html>"],
  ["an empty object", "{}"],
  [
    "an incomplete list",
    answer(
      [way({ shop: "mall" })],
      'runtime error: Query timed out in "query" at line 5 after 9 seconds.',
    ),
  ],
  ["a full server", answer([], "runtime error: Query ran out of memory")],
])("rejects %s without repeating it", (_, body) => {
  expect(() => parseSurroundings(body)).toThrow(/^(?!.*48\.1402).*$/s);
});
