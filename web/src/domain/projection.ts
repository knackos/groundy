import type { LatLon } from "./geo";

/** Metres to the east and to the north in the system of a grid. */
export type GridPoint = { x: number; y: number };
/** `gk3`: Gauß-Krüger zone 3 (EPSG:31467). `lcc`: Lambert conic for Europe (EPSG:3034). */
export type Projection = "gk3" | "lcc";

type Ellipsoid = { a: number; e2: number };

const ellipsoid = (a: number, inverseFlattening: number): Ellipsoid => {
  const f = 1 / inverseFlattening;
  return { a, e2: f * (2 - f) };
};
const WGS84 = ellipsoid(6378137, 298.257223563);
const GRS80 = ellipsoid(6378137, 298.257222101);
const BESSEL = ellipsoid(6377397.155, 299.1528128);

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Converts a WGS 84 point. The error is a few metres at most, far below the size of a cell. */
export function project(point: LatLon, projection: Projection): GridPoint {
  const lat = radians(point.lat);
  const lon = radians(point.lon);
  return projection === "gk3"
    ? transverseMercator(toBessel(lat, lon))
    : lambertConic(lat, lon);
}

/** From WGS 84 to the Potsdam datum, by a shift, small rotations and a scale (EPSG:1777, reversed). */
function toBessel(lat: number, lon: number): { lat: number; lon: number } {
  const normal = WGS84.a / Math.sqrt(1 - WGS84.e2 * Math.sin(lat) ** 2);
  const scale = 1 + 6.7e-6;
  const x = (normal * Math.cos(lat) * Math.cos(lon) - 598.1) / scale;
  const y = (normal * Math.cos(lat) * Math.sin(lon) - 73.7) / scale;
  const z = (normal * (1 - WGS84.e2) * Math.sin(lat) - 418.2) / scale;
  const rx = radians(0.202 / 3600);
  const ry = radians(0.045 / 3600);
  const rz = radians(-2.455 / 3600);
  const east = x + rz * y - ry * z;
  const north = -rz * x + y + rx * z;
  const up = ry * x - rx * y + z;

  const { a, e2 } = BESSEL;
  const fromAxis = Math.hypot(east, north);
  let result = Math.atan2(up, fromAxis * (1 - e2));
  for (let round = 0; round < 5; round++) {
    const sine = Math.sin(result);
    const n = a / Math.sqrt(1 - e2 * sine ** 2);
    result = Math.atan2(up + e2 * n * sine, fromAxis);
  }
  return { lat: result, lon: Math.atan2(north, east) };
}

/** Central meridian 9° E, scale 1, false easting 3,500,000 m. */
function transverseMercator({ lat, lon }: { lat: number; lon: number }) {
  const { a, e2 } = BESSEL;
  const second = e2 / (1 - e2);
  const n = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
  const t = Math.tan(lat) ** 2;
  const c = second * Math.cos(lat) ** 2;
  const d = (lon - radians(9)) * Math.cos(lat);
  const meridian =
    a *
    ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * lat -
      ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) *
        Math.sin(2 * lat) +
      ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * lat) -
      ((35 * e2 ** 3) / 3072) * Math.sin(6 * lat));
  return {
    x:
      3_500_000 +
      n *
        (d +
          ((1 - t + c) * d ** 3) / 6 +
          ((5 - 18 * t + t ** 2 + 72 * c - 58 * second) * d ** 5) / 120),
    y:
      meridian +
      n *
        Math.tan(lat) *
        (d ** 2 / 2 +
          ((5 - t + 9 * c + 4 * c ** 2) * d ** 4) / 24 +
          ((61 - 58 * t + t ** 2 + 600 * c - 330 * second) * d ** 6) / 720),
  };
}

/** Parallels 35° and 65° N, origin 52° N 10° E at 4,000,000 / 2,800,000 m. */
function lambertConic(lat: number, lon: number): GridPoint {
  const { a, e2 } = GRS80;
  const e = Math.sqrt(e2);
  const m = (at: number) =>
    Math.cos(at) / Math.sqrt(1 - e2 * Math.sin(at) ** 2);
  const t = (at: number) =>
    Math.tan(Math.PI / 4 - at / 2) /
    ((1 - e * Math.sin(at)) / (1 + e * Math.sin(at))) ** (e / 2);
  const south = radians(35);
  const north = radians(65);
  const n = Math.log(m(south) / m(north)) / Math.log(t(south) / t(north));
  const radius = (at: number) => (a * m(south) * (t(at) / t(south)) ** n) / n;
  const angle = n * (lon - radians(10));
  return {
    x: 4_000_000 + radius(lat) * Math.sin(angle),
    y: 2_800_000 + radius(radians(52)) - radius(lat) * Math.cos(angle),
  };
}
