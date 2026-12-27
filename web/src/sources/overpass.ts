import { z } from "zod";
import {
  RADIUS_METRES,
  type FacilityKind,
  type MapObject,
} from "@/domain/facilities";
import type { LatLon, Shape } from "@/domain/geo";
import { parseJsonBody, SourceFormatError } from "./format";

export type Surroundings = {
  /** Official key of the town, of its district if the town has none, or `null` outside Germany. */
  townKey: string | null;
  objects: MapObject[];
};

const TOWN_KEY = "de:amtlicher_gemeindeschluessel";
const MIN_FLOORS = 8;
const MIN_HEIGHT = 25;

const position = z.object({ lat: z.number(), lon: z.number() });
const geometry = z.array(position.nullable()).optional();

const answerSchema = z.object({
  remark: z.string().optional(),
  elements: z.array(
    z.object({
      type: z.enum(["node", "way", "relation", "area"]),
      tags: z.record(z.string(), z.string()).default({}),
      lat: z.number().optional(),
      lon: z.number().optional(),
      geometry,
      members: z.array(z.object({ role: z.string(), geometry })).optional(),
    }),
  ),
});

type MapElement = z.infer<typeof answerSchema>["elements"][number];
type Tags = Record<string, string>;

/** The town of the point and everything within the radius that may count as a facility. */
export function surroundingsQuery({ lat, lon }: LatLon): string {
  const point = `${lat.toFixed(6)},${lon.toFixed(6)}`;
  const around = `around:${RADIUS_METRES},${point}`;
  // Most mapped heights are far below the limit. Leaving them out here makes the answer for a
  // city centre several times smaller.
  const height = `[height~"^(2[5-9]|[3-9][0-9]|[1-9][0-9][0-9])"]`;
  // "out tags" would leave out the members of relations, and with them their outlines.
  return `[out:json][timeout:8];
is_in(${point})->.a;
area.a["${TOWN_KEY}"][admin_level~"^[4-8]$"]->.t;
.t out tags;
(way(${around})[railway~"^(rail|light_rail|subway)$"][!service];
 way(${around})[highway~"^(motorway|trunk|primary)$"];
 nwr(${around})[amenity=fuel];
 nwr(${around})[shop=mall];
 wr(${around})[building]["building:levels"~"^([89]|[1-9][0-9]+)([.][0-9]+)?$"];
 wr(${around})[building]${height}[!"building:levels"];)->.found;
(node.found; way.found;);
out tags geom;
rel.found;
out geom;`;
}

export function parseSurroundings(body: string): Surroundings {
  const parsed = answerSchema.safeParse(parseJsonBody(body));
  if (!parsed.success) {
    throw new SourceFormatError("the answer has an unexpected form");
  }
  const { remark = "", elements } = parsed.data;
  // Overpass reports a time-out with status 200 and the part of the list it has so far.
  if (/error|timed out/i.test(remark)) {
    throw new SourceFormatError("the answer is incomplete");
  }
  return {
    townKey: townKeyOf(elements),
    objects: elements.flatMap(toMapObjects),
  };
}

/** The longest one, as shorter keys belong to states, regions and districts. */
function townKeyOf(elements: MapElement[]): string | null {
  const [town] = elements
    .filter(({ type }) => type === "area")
    .map(({ tags }) => ({
      key: tags[TOWN_KEY] ?? "",
      level: Number(tags.admin_level),
    }))
    // Associations of municipalities have 9 digits and are not in the register.
    .filter(({ key }) => /^\d{2,8}$/.test(key))
    .toSorted((a, b) => b.key.length - a.key.length || b.level - a.level);
  return town?.key ?? null;
}

function toMapObjects(element: MapElement): MapObject[] {
  const { tags } = element;
  if (element.type === "area") return [];
  return kindsOf(tags).flatMap((kind) => {
    const isLine =
      kind === "railway" || kind === "motorway" || kind === "main_road";
    const shape = shapeOf(element, isLine);
    if (!shape) return [];
    const name =
      kind === "railway"
        ? undefined
        : isLine
          ? (tags.ref?.replaceAll(/; */g, " / ") ?? tags.name)
          : tags.name;
    const floors = kind === "large_building" ? floorsOf(tags) : undefined;
    return [
      {
        kind,
        ...(name && { name }),
        ...(floors && { floors }),
        shape,
      },
    ];
  });
}

/** One object can be a shopping centre and a large building at once. */
function kindsOf(tags: Tags): FacilityKind[] {
  const kinds: FacilityKind[] = [];
  const { railway = "", highway, tunnel = "no" } = tags;
  if (tunnel === "no" || tunnel === "building_passage") {
    // Like sidings, tracks to a factory or a barracks see next to no trains.
    const isSiding =
      tags.service || /^(industrial|military)$/.test(tags.usage ?? "");
    if (/^(rail|light_rail|subway)$/.test(railway) && !isSiding) {
      kinds.push("railway");
    }
    if (
      highway === "motorway" ||
      (highway === "trunk" && tags.motorroad === "yes")
    ) {
      kinds.push("motorway");
    } else if (highway === "trunk" || highway === "primary") {
      kinds.push("main_road");
    }
  }
  if (tags.amenity === "fuel") kinds.push("fuel");
  if (tags.shop === "mall") kinds.push("mall");
  if (tags.building && isLarge(tags)) kinds.push("large_building");
  return kinds;
}

function isLarge(tags: Tags): boolean {
  const floors = floorsOf(tags);
  if (floors !== undefined) return floors >= MIN_FLOORS;
  const height = /^(\d+(?:\.\d+)?)(?: ?m)?$/.exec(tags.height ?? "")?.[1];
  return Number(height ?? 0) >= MIN_HEIGHT;
}

function floorsOf(tags: Tags): number | undefined {
  const text = tags["building:levels"] ?? "";
  return /^\d+(\.\d+)?$/.test(text) ? Math.floor(Number(text)) : undefined;
}

function shapeOf(element: MapElement, isLine: boolean): Shape | null {
  const { type, lat, lon, members = [] } = element;
  if (type === "node") {
    return lat === undefined || lon === undefined
      ? null
      : { type: "point", at: { lat, lon } };
  }
  if (type === "way") {
    const points = known(element.geometry);
    if (points.length === 0) return null;
    return isClosed(points) && !isLine
      ? { type: "area", outer: [points], inner: [] }
      : { type: "line", points };
  }
  const ringsOf = (role: string) =>
    toRings(
      members
        .filter((member) => member.role === role)
        .map((member) => known(member.geometry)),
    );
  const outer = ringsOf("outer");
  return outer.length === 0
    ? null
    : { type: "area", outer, inner: ringsOf("inner") };
}

const known = (points: MapElement["geometry"] = []): LatLon[] =>
  points.filter((point) => point !== null);

const same = (a?: LatLon, b?: LatLon) => a?.lat === b?.lat && a?.lon === b?.lon;

const isClosed = (points: LatLon[]) =>
  points.length > 3 && same(points[0], points.at(-1));

/** Large outlines are split into several ways, in any order and direction. */
function toRings(parts: LatLon[][]): LatLon[][] {
  const open = parts.filter((part) => part.length > 1);
  const rings: LatLon[][] = [];
  for (let ring = open.shift(); ring; ring = open.shift()) {
    while (!isClosed(ring)) {
      const end: LatLon | undefined = ring.at(-1);
      const next = open.findIndex(
        (part) => same(part[0], end) || same(part.at(-1), end),
      );
      const part = open[next];
      if (!part) break;
      open.splice(next, 1);
      const onward: LatLon[] = same(part[0], end) ? part : part.toReversed();
      ring = [...ring, ...onward.slice(1)];
    }
    const [first] = ring;
    rings.push(isClosed(ring) || !first ? ring : [...ring, first]);
  }
  return rings;
}
