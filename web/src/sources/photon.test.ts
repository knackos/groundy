import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { parsePhoton, photonUrl } from "./photon";

const fixture = (name: string) =>
  readFileSync(
    new URL(
      `../../test/fixtures/location/photon-${name}.json`,
      import.meta.url,
    ),
    "utf8",
  );
const answer = (properties: object, coordinates: unknown = [10, 50]) =>
  JSON.stringify({
    type: "FeatureCollection",
    features: [
      { type: "Feature", geometry: { type: "Point", coordinates }, properties },
    ],
  });
const house = {
  type: "house",
  street: "Hauptstraße",
  housenumber: "5",
  city: "Merzen",
  countrycode: "DE",
};

test("asks for houses and streets in Germany only", () => {
  const url = new URL(photonUrl("https://example.org/api/", "Am Bach 1 & 2"));
  expect(url.origin + url.pathname).toBe("https://example.org/api/");
  expect(url.searchParams.get("q")).toBe("Am Bach 1 & 2");
  expect(url.searchParams.get("lang")).toBe("de");
  expect(url.searchParams.get("limit")).toBe("20");
  expect(url.searchParams.getAll("layer")).toEqual(["house", "street"]);
  expect(url.searchParams.get("bbox")).toBe("5.8,47.2,15.1,55.1");
});

test("reads houses", () => {
  expect(parsePhoton(fixture("house"))[0]).toEqual({
    street: "Leopoldstraße",
    houseNumber: "50",
    postalCode: "80802",
    town: "München",
    district: "Schwabing",
    state: "Bayern",
    at: { lat: 48.1578048, lon: 11.5853266 },
  });
});

test("reads streets, whose name is in another field", () => {
  const [first] = parsePhoton(fixture("unknown-number"));
  expect(first).toMatchObject({ street: "Leopoldstraße", town: "München" });
  expect(first?.houseNumber).toBeUndefined();
});

test("leaves out hits abroad and without street or town", () => {
  expect(parsePhoton(answer(house))).toHaveLength(1);
  expect(parsePhoton(answer({ ...house, countrycode: "AT" }))).toEqual([]);
  expect(parsePhoton(answer({ ...house, street: undefined }))).toEqual([]);
  expect(parsePhoton(answer({ ...house, city: undefined }))).toEqual([]);
});

test.each([
  ["a web page", "<html>Leopoldstraße</html>"],
  ["an empty object", "{}"],
  ["a text as coordinate", answer(house, ["10", "50"])],
])("rejects %s without repeating it", (_, body) => {
  expect(() => parsePhoton(body)).toThrow(/^(?!.*Leopold).*$/s);
});
