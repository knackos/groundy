export type LatLon = { lat: number; lon: number };

/** An object on the map. The rings of an area are closed: the first point is also the last. */
export type Shape =
  | { type: "point"; at: LatLon }
  | { type: "line"; points: LatLon[] }
  | { type: "area"; outer: LatLon[][]; inner: LatLon[][] };

const METRES_PER_DEGREE = 111_195;

type Nearest = { at: LatLon; metres: number };

/** The part of the shape closest to `from`. Accurate for a few kilometres. */
export function nearestPoint(from: LatLon, shape: Shape): Nearest {
  switch (shape.type) {
    case "point":
      return nearestOnLine(from, [shape.at]);
    case "line":
      return nearestOnLine(from, shape.points);
    case "area":
      if (contains(shape, from)) return { at: from, metres: 0 };
      return [...shape.outer, ...shape.inner]
        .map((ring) => nearestOnLine(from, ring))
        .reduce(closer);
  }
}

/** Whether the point lies in an area, and not in one of its holes. */
export function contains(shape: Shape, point: LatLon): boolean {
  if (shape.type !== "area") return false;
  const inRing = (ring: LatLon[]) => surrounds(ring, point);
  return shape.outer.some(inRing) && !shape.inner.some(inRing);
}

const closer = (a: Nearest, b: Nearest) => (b.metres < a.metres ? b : a);

/** On a flat map around `from`: the error within a kilometre is far below a metre. */
function nearestOnLine(from: LatLon, points: LatLon[]): Nearest {
  const perLon = METRES_PER_DEGREE * Math.cos((from.lat * Math.PI) / 180);
  const flat = points.map(({ lat, lon }) => ({
    x: (lon - from.lon) * perLon,
    y: (lat - from.lat) * METRES_PER_DEGREE,
  }));
  let nearest: Nearest = { at: from, metres: Infinity };
  for (const [index, end] of flat.entries()) {
    const start = flat[index - 1] ?? end;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const squared = dx * dx + dy * dy;
    const share =
      squared === 0
        ? 0
        : Math.min(1, Math.max(0, -(start.x * dx + start.y * dy) / squared));
    const x = start.x + share * dx;
    const y = start.y + share * dy;
    nearest = closer(nearest, {
      at: { lat: from.lat + y / METRES_PER_DEGREE, lon: from.lon + x / perLon },
      metres: Math.hypot(x, y),
    });
  }
  return nearest;
}

/** Counts how often a ray to the east crosses the ring: an odd number means inside. */
function surrounds(ring: LatLon[], { lat, lon }: LatLon): boolean {
  let inside = false;
  for (const [index, end] of ring.entries()) {
    const start = ring[index - 1] ?? end;
    if (start.lat > lat === end.lat > lat) continue;
    const crossing =
      start.lon +
      ((lat - start.lat) / (end.lat - start.lat)) * (end.lon - start.lon);
    if (lon < crossing) inside = !inside;
  }
  return inside;
}
