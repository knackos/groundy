import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { parsePhoton } from "@/sources/photon";
import {
  addressLabel,
  judgeAddresses,
  parseAddressQuery,
  type Address,
} from "./address-query";

const recorded = (name: string) =>
  parsePhoton(
    readFileSync(
      new URL(
        `../../test/fixtures/location/photon-${name}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
const address = (changes: Partial<Address> = {}): Address => ({
  street: "Leopoldstraße",
  houseNumber: "50",
  postalCode: "80802",
  town: "München",
  district: "Schwabing",
  state: "Bayern",
  at: { lat: 48.1578, lon: 11.5853 },
  ...changes,
});
const matches = (input: string, changes?: Partial<Address>) =>
  judgeAddresses(input, [address(changes)])[0]?.matches;

test.each([
  [
    "Leopoldstraße 50, 80802 München",
    {
      postalCode: "80802",
      houseNumber: "50",
      words: ["leopoldstrasse", "muenchen"],
    },
  ],
  [
    "Leopoldstr. 12 a München",
    { houseNumber: "12a", words: ["leopoldstrasse", "muenchen"] },
  ],
  [
    "Straße des 17. Juni 135 Berlin",
    {
      houseNumber: "135",
      words: ["strasse", "des", "17", "juni", "berlin"],
    },
  ],
  [
    "Straße des 17. Juni Berlin",
    { words: ["strasse", "des", "17", "juni", "berlin"] },
  ],
  ["Holstenstraße Kiel", { words: ["holstenstrasse", "kiel"] }],
  ["Am Bach 55 – 57", { houseNumber: "55-57", words: ["am", "bach"] }],
  ["Am Bach 12/1", { houseNumber: "12/1", words: ["am", "bach"] }],
  [
    "Am Bach 5, D-80802 München",
    {
      postalCode: "80802",
      houseNumber: "5",
      words: ["am", "bach", "muenchen"],
    },
  ],
  ["%", null],
  ["", null],
])("%s", (input, expected) => {
  expect(parseAddressQuery(input)).toEqual(expected);
});

test.each([
  ["5 d, 10117 Kiel", "5d"],
  ["5 D 10117 Kiel", "5d"],
  ["5d, D-10117 Kiel", "5d"],
  ["5, D 10117 Kiel", "5"],
  ["5 D-10117 Kiel", "5"],
  ["5, D10117 Kiel", "5"],
])("tells the D of Germany from the letter of the house: %s", (end, number) => {
  expect(parseAddressQuery(`Am Bach ${end}`)).toEqual({
    postalCode: "10117",
    houseNumber: number,
    words: ["am", "bach", "kiel"],
  });
});

test("looks at the first 120 characters only", () => {
  expect(parseAddressQuery("a".repeat(10_000))?.words).toEqual([
    "a".repeat(120),
  ]);
});

test("one house with several entries is one hit", () => {
  const hits = judgeAddresses(
    "Leopoldstraße 50, 80802 München",
    recorded("house"),
  );
  expect(hits).toHaveLength(1);
  expect(hits[0]).toMatchObject({ precision: "house", matches: true });
  expect(hits[0] && addressLabel(hits[0])).toBe(
    "Leopoldstraße 50, 80802 München",
  );
});

test("two spellings of a street are one address", () => {
  const hits = judgeAddresses("Schloßplatz 6 Wiesbaden", [
    address({ street: "Schlossplatz", houseNumber: "6", town: "Wiesbaden" }),
    address({ street: "Schloßplatz", houseNumber: "6", town: "Wiesbaden" }),
  ]);
  expect(hits).toHaveLength(1);
});

test("takes the entry closest to a known point", () => {
  const near = { lat: 48.1579472, lon: 11.5851421 };
  const [hit] = judgeAddresses(
    "Leopoldstraße 50, 80802 München",
    recorded("house"),
    near,
  );
  expect(hit?.at).toEqual(near);
});

test("an unknown house number leads to the street and is named", () => {
  const hits = judgeAddresses(
    "Leopoldstraße 5000 München",
    recorded("unknown-number"),
  );
  expect(hits.map(({ postalCode }) => postalCode)).toEqual([
    "80807",
    "80804",
    "80802",
  ]);
  for (const hit of hits) {
    expect(hit).toMatchObject({
      precision: "street",
      missingNumber: "5000",
      matches: true,
    });
  }
  expect(hits.map(addressLabel)).toContain("Leopoldstraße 5000, 80802 München");
});

test("a street that does not exist only has similar ones", () => {
  const hits = judgeAddresses(
    "Musterstraße 12, 24103 Kiel",
    recorded("unknown-street"),
  );
  expect(hits.length).toBeGreaterThan(0);
  expect(hits.filter((hit) => hit.matches)).toEqual([]);
});

test("the same address in several towns gives several hits", () => {
  const hits = judgeAddresses(
    "Hauptstraße 5 Neuenkirchen",
    recorded("several-towns"),
  ).filter((hit) => hit.matches);
  expect(hits.map(({ postalCode }) => postalCode)).toEqual([
    "29643",
    "17498",
    "49326",
  ]);
});

test("a sight abroad matches nothing", () => {
  const hits = judgeAddresses("Eiffelturm Paris", recorded("abroad"));
  expect(hits.filter((hit) => hit.matches)).toEqual([]);
});

test("a date in the name of the street is not the number", () => {
  const hits = judgeAddresses(
    "Straße des 17. Juni 135 Berlin",
    recorded("date-in-name"),
  );
  expect(hits).toHaveLength(1);
  expect(hits[0]).toMatchObject({ matches: true, houseNumber: "135" });
});

test.each([
  ["Leopold Straße 50 München", true],
  ["Leopoldstr. 50", true],
  ["München, Leopoldstraße 50", true],
  ["Leopoldstraße 50, Schwabing, Bayern", true],
  ["Leopoldstraße 50, 80802 München, Deutschland", true],
  ["Leopoldstraße 50, 80331 München", false],
  ["Leopoldstraße 50, Augsburg", false],
  ["Leopold 50 München", false],
  ["Leopoldstraße 51 München", false],
  ["Leopoldstraße München", false],
])("%s matches Leopoldstraße 50: %s", (input, expected) => {
  expect(matches(input)).toBe(expected);
});

test.each([
  ["55", "55-57", true],
  ["57", "55-57", true],
  ["55-57", "55-57", true],
  ["56", "55-57", false],
  ["12 A", "12a", true],
  ["12", "12a", false],
  ["1", "12/1", false],
])("number %s is found as %s: %s", (entered, houseNumber, expected) => {
  expect(matches(`Leopoldstraße ${entered} München`, { houseNumber })).toBe(
    expected,
  );
});

test("streets are left out once a house matches", () => {
  const hits = judgeAddresses("Leopoldstraße 50 München", [
    address({ houseNumber: undefined }),
    address(),
  ]);
  expect(hits.map(({ precision }) => precision)).toEqual(["house"]);
});

test("matching hits come first, ten at most", () => {
  const similar = Array.from({ length: 12 }, (_, index) =>
    address({ street: `Weg ${index}` }),
  );
  const hits = judgeAddresses("Leopoldstraße 50 München", [
    ...similar,
    address(),
  ]);
  expect(hits).toHaveLength(10);
  expect(hits[0]?.matches).toBe(true);
});

test("the label of a street without number or postcode", () => {
  const [hit] = judgeAddresses("Leopoldstraße München", [
    address({ houseNumber: undefined, postalCode: undefined }),
  ]);
  expect(hit && addressLabel(hit)).toBe("Leopoldstraße, München");
});

test("the same address in two villages of a town is two addresses", () => {
  const village = (district: string, lat: number) =>
    address({
      street: "Dorfstraße",
      houseNumber: "5",
      postalCode: "17291",
      town: "Nordwestuckermark",
      district,
      at: { lat, lon: 13.7 },
    });
  const found = [village("Fürstenwerder", 53.3), village("Naugarten", 53.4)];
  expect(
    judgeAddresses("Dorfstraße 5, 17291 Nordwestuckermark", found).map(
      ({ district, matches }) => [district, matches],
    ),
  ).toEqual([
    ["Fürstenwerder", true],
    ["Naugarten", true],
  ]);
  expect(
    judgeAddresses("Dorfstraße 5, Naugarten", found)
      .filter((hit) => hit.matches)
      .map(({ district }) => district),
  ).toEqual(["Naugarten"]);
});

test("a house in one town does not hide the street in another", () => {
  const street = (town: string, lat: number, houseNumber?: string) =>
    address({
      street: "Hauptstraße",
      town,
      district: "Neuenkirchen",
      houseNumber,
      at: { lat, lon: 8 },
    });
  const hits = judgeAddresses("Hauptstraße 5 Neuenkirchen", [
    street("Neuenkirchen", 52.2, "5"),
    street("Neuenkirchen", 52.201),
    street("Melle", 52.4),
  ]);
  expect(hits.map(({ town, precision }) => [town, precision])).toEqual([
    ["Neuenkirchen", "house"],
    ["Melle", "street"],
  ]);
});

test.each([
  ["12", "12;14"],
  ["14", "12;14"],
  ["14", "12,14"],
  ["5a", "5a-c"],
  ["5a-c", "5a-c"],
  ["5 d", "5 d"],
  ["12/1", "12/1"],
  ["57", "55-57"],
])("a link to number %s, found as %s, leads back", (entered, houseNumber) => {
  const found = [address({ houseNumber })];
  const [hit] = judgeAddresses(
    `Leopoldstraße ${entered}, 80802 München`,
    found,
  );
  expect(hit?.matches).toBe(true);
  const label = hit ? addressLabel(hit) : "";
  expect(judgeAddresses(label, found)[0]?.matches).toBe(true);
});

test("a link to a similar address leads back as well", () => {
  const found = [address({ houseNumber: "12;14" })];
  const [similar] = judgeAddresses("Leopoldweg 3, München", found);
  const label = similar ? addressLabel(similar) : "";
  expect(judgeAddresses(label, found)[0]?.matches).toBe(true);
});
