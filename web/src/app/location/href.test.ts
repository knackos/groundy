import { expect, test } from "vitest";
import { locationDetailsHref, locationHref, parseLocation } from "./href";

const read = (href: string) =>
  parseLocation(
    Object.fromEntries(new URL(href, "https://groundy.example").searchParams),
  );

test("a link leads back to the same address and point", () => {
  const at = { lat: 48.161234567, lon: 11.5861 };
  const address = "Größe & Söhne-Straße 5?, 80802 München";
  const href = locationHref(at, address);
  expect(href).toMatch(/^\/location\?lat=48\.16123&lon=11\.58610&address=/);
  expect(read(href)).toEqual({ at: { lat: 48.16123, lon: 11.5861 }, address });
});

test("a point chosen on the map has no address", () => {
  const href = locationHref({ lat: 48, lon: 11 });
  expect(href).toBe("/location?lat=48.00000&lon=11.00000");
  expect(read(href)).toEqual({ at: { lat: 48, lon: 11 } });
});

test("the details of an address have their own link", () => {
  expect(locationDetailsHref({ lat: 48.1578, lon: 11.58533 }, "A & B")).toBe(
    "/location/details?lat=48.15780&lon=11.58533&address=A+%26+B",
  );
});

test.each([
  ["no coordinates", {}],
  ["a missing one", { lat: "48.1" }],
  ["an empty one", { lat: "", lon: "11.5" }],
  ["a text", { lat: "abc", lon: "11.5" }],
  ["NaN", { lat: "NaN", lon: "11.5" }],
  ["a number that is too large", { lat: "1e999", lon: "11.5" }],
  ["another way to write numbers", { lat: "0x30", lon: "11.5" }],
  ["Paris", { lat: "48.85", lon: "2.35" }],
  ["Rome", { lat: "41.9", lon: "12.5" }],
])("rejects %s", (_, params) => {
  expect(parseLocation(params)).toBeNull();
});

test("takes the first of several values", () => {
  expect(
    parseLocation({
      lat: ["48", "50"],
      lon: ["11", "x"],
      address: ["A 1", "B 2"],
    }),
  ).toEqual({ at: { lat: 48, lon: 11 }, address: "A 1" });
});

test("cuts long addresses and ignores empty ones", () => {
  const params = { lat: "48", lon: "11" };
  expect(
    parseLocation({ ...params, address: "a".repeat(500) })?.address,
  ).toHaveLength(120);
  expect(parseLocation({ ...params, address: "  " })).toEqual({
    at: { lat: 48, lon: 11 },
  });
});
