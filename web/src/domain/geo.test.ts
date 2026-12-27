import { expect, test } from "vitest";
import { contains, nearestPoint, type LatLon, type Shape } from "./geo";

const p: LatLon = { lat: 50, lon: 10 };

const square = (half: number): LatLon[] => [
  { lat: 50 - half, lon: 10 - half },
  { lat: 50 - half, lon: 10 + half },
  { lat: 50 + half, lon: 10 + half },
  { lat: 50 + half, lon: 10 - half },
  { lat: 50 - half, lon: 10 - half },
];

test("measures the distance to a point", () => {
  const to = (lat: number, lon: number) =>
    nearestPoint(p, { type: "point", at: { lat, lon } }).metres;
  expect(to(50.001, 10)).toBeCloseTo(111.2, 0);
  expect(to(50, 10.001)).toBeCloseTo(71.5, 0);
});

test("measures to the line, not to its corners 7 km away", () => {
  const line: Shape = {
    type: "line",
    points: [
      { lat: 50.001, lon: 9.9 },
      { lat: 50.001, lon: 10.1 },
    ],
  };
  const nearest = nearestPoint(p, line);
  expect(nearest.metres).toBeCloseTo(111.2, 0);
  expect(nearest.at.lat).toBeCloseTo(50.001, 5);
  expect(nearest.at.lon).toBeCloseTo(10, 5);
});

test("does not extend a line beyond its ends", () => {
  const line: Shape = {
    type: "line",
    points: [
      { lat: 50, lon: 10.001 },
      { lat: 50, lon: 10.002 },
    ],
  };
  expect(nearestPoint(p, line).metres).toBeCloseTo(71.5, 0);
});

test("copes with a line whose points are all the same", () => {
  const at = { lat: 50.001, lon: 10 };
  expect(
    nearestPoint(p, { type: "line", points: [at, at] }).metres,
  ).toBeCloseTo(111.2, 0);
});

test("a point inside an area is no distance away", () => {
  const area: Shape = { type: "area", outer: [square(0.001)], inner: [] };
  expect(contains(area, p)).toBe(true);
  expect(nearestPoint(p, area)).toEqual({ at: p, metres: 0 });
});

test("a courtyard does not belong to the area", () => {
  const area: Shape = {
    type: "area",
    outer: [square(0.001)],
    inner: [square(0.0005)],
  };
  expect(contains(area, p)).toBe(false);
  expect(nearestPoint(p, area).metres).toBeCloseTo(35.7, 0);
});

test("only areas contain a point", () => {
  expect(contains({ type: "point", at: p }, p)).toBe(false);
  expect(contains({ type: "line", points: square(0.001) }, p)).toBe(false);
});
