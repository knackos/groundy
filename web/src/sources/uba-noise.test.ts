import { expect, test } from "vitest";
import leopoldstrasse from "../../test/fixtures/location/noise-leopoldstrasse.json";
import munich from "../../test/fixtures/location/noise-munich.json";
import { SourceFormatError } from "./format";
import { NOISE_LAYERS, noiseRequest, parseNoise } from "./uba-noise";

const answer = (...categories: string[]) =>
  JSON.stringify({
    features: categories.map((category) => ({ attributes: { category } })),
  });

test.each([
  ["Lden5559", 55, 59],
  ["Lden6064", 60, 64],
  ["Lden6569", 65, 69],
  ["Lden7074", 70, 74],
  ["LdenGreaterThan75", 75, null],
])("reads %s", (category, from, to) => {
  expect(parseNoise(answer(category), "day")).toEqual({ from, to });
});

test.each([
  ["Lnight5054", 50, 54],
  ["Lnight5559", 55, 59],
  ["Lnight6064", 60, 64],
  ["Lnight6569", 65, 69],
  ["LnightGreaterThan70", 70, null],
])("reads %s", (category, from, to) => {
  expect(parseNoise(answer(category), "night")).toEqual({ from, to });
});

test("reads recorded answers", () => {
  expect(parseNoise(JSON.stringify(leopoldstrasse["4210"]), "day")).toEqual({
    from: 60,
    to: 64,
  });
  for (const layer of NOISE_LAYERS.rail.day) {
    const body = munich[String(layer) as keyof typeof munich];
    expect(parseNoise(JSON.stringify(body), "day")).toBeNull();
  }
});

test("of several areas the higher band counts", () => {
  expect(parseNoise(answer("Lden5559", "Lden6569"), "day")?.from).toBe(65);
});

test.each([
  ["an unknown band", answer("Lden4049")],
  ["a band of the night", answer("Lnight5054")],
  ["a missing category", '{"features":[{"attributes":{}}]}'],
  ["an empty object", "{}"],
  ["an error with status 200", '{"error":{"code":500,"message":"Error"}}'],
  ["an error next to a list", '{"error":{"code":500},"features":[]}'],
  ["a web page", "<!doctype html><html></html>"],
])("refuses %s", (_, body) => {
  expect(() => parseNoise(body, "day")).toThrow(SourceFormatError);
});

test("asks for the bands at a point", () => {
  expect(
    Object.fromEntries(noiseRequest({ lat: 48.1402, lon: 11.56 })),
  ).toEqual({
    geometry: "11.560000,48.140200",
    geometryType: "esriGeometryPoint",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "category",
    returnGeometry: "false",
    f: "json",
  });
  expect(NOISE_LAYERS).toEqual({
    road: { day: [4110, 4210], night: [4120, 4220] },
    rail: { day: [5110, 5210], night: [5120, 5220] },
  });
});

test("asks for the bands close to a point", () => {
  const body = noiseRequest({ lat: 48.1402, lon: 11.56 }, 10);
  expect(body.get("geometry")).toBe("11.560000,48.140200");
  expect(body.get("distance")).toBe("10");
  expect(body.get("units")).toBe("esriSRUnit_Meter");
});
