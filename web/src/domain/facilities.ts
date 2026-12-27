import { contains, nearestPoint, type LatLon, type Shape } from "./geo";

export const RADIUS_METRES = 1000;

export const FACILITY_KINDS = [
  "railway",
  "motorway",
  "main_road",
  "fuel",
  "mall",
  "large_building",
] as const;
export type FacilityKind = (typeof FACILITY_KINDS)[number];

export type MapObject = {
  kind: FacilityKind;
  name?: string;
  floors?: number;
  shape: Shape;
};

/** One kind of facility with its nearest object. */
export type FacilityRow = {
  kind: FacilityKind;
  /** Rounded to 10 m. */
  metres: number;
  at: LatLon;
  name?: string;
  floors?: number;
  /** `null` for railways and roads: the map splits them into many pieces. */
  count: number | null;
  /** Where the further objects are. Empty for railways and roads. */
  others: LatLon[];
};

export type Facilities = {
  /** Sorted by distance. */
  found: FacilityRow[];
  missing: FacilityKind[];
  /** Buildings the address itself lies in. */
  own: { kind: "mall" | "large_building"; floors?: number }[];
};

/** `exact`: the point is known to the house, so a building around it is that house. */
export function facilitiesAround(
  point: LatLon,
  objects: MapObject[],
  { exact }: { exact: boolean },
): Facilities {
  const own: Facilities["own"] = [];
  const others: MapObject[] = [];
  for (const object of withoutDoubles(objects)) {
    const { kind, floors, shape } = object;
    if (
      exact &&
      (kind === "mall" || kind === "large_building") &&
      contains(shape, point)
    ) {
      own.push({ kind, floors });
    } else {
      others.push(object);
    }
  }
  const found = FACILITY_KINDS.flatMap((kind) => {
    const row = toRow(
      point,
      others.filter((object) => object.kind === kind),
    );
    return row ? [row] : [];
  }).toSorted((a, b) => a.metres - b.metres);
  return {
    found,
    missing: FACILITY_KINDS.filter(
      (kind) => !found.some((row) => row.kind === kind),
    ),
    own,
  };
}

/** Some facilities are on the map twice: as an area and as a point inside it. */
function withoutDoubles(objects: MapObject[]): MapObject[] {
  return objects.filter(
    ({ kind, shape }) =>
      shape.type !== "point" ||
      !objects.some(
        (other) => other.kind === kind && contains(other.shape, shape.at),
      ),
  );
}

function toRow(point: LatLon, objects: MapObject[]): FacilityRow | null {
  const [nearest, ...others] = objects
    .map((object) => ({ ...object, ...nearestPoint(point, object.shape) }))
    .filter(({ metres }) => metres <= RADIUS_METRES)
    .toSorted((a, b) => a.metres - b.metres);
  if (!nearest) return null;
  const { kind, name, floors, at, metres } = nearest;
  const single =
    kind === "railway" || kind === "motorway" || kind === "main_road";
  return {
    kind,
    metres: Math.round(metres / 10) * 10,
    at,
    name,
    floors,
    count: single ? null : others.length + 1,
    others: single ? [] : others.map((other) => other.at),
  };
}
