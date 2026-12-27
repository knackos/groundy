import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { judgeAddresses } from "@/domain/address-query";
import { facilitiesAround } from "@/domain/facilities";
import { nearestPoint, type LatLon } from "@/domain/geo";
import { normalise } from "@/domain/place-name";
import { parseSurroundings } from "@/sources/overpass";
import { parsePhoton } from "@/sources/photon";
import type { LocationReader } from "./location-reader";

const ADDRESSES: [RegExp, string][] = [
  [/^leopoldstrasse 50 /, "photon-house"],
  [/^leopoldstrasse 5000 /, "photon-unknown-number"],
  [/^musterstrasse 12 /, "photon-unknown-street"],
  [/^hauptstrasse 5 /, "photon-several-towns"],
  [/^eiffelturm /, "photon-abroad"],
];
/** The address search fails for this input, so that tests can see how that is shown. */
const FAILING = "stoerungsweg 1";

const SURROUNDINGS: [LatLon, string][] = [
  [{ lat: 48.1402, lon: 11.56 }, "overpass-munich"],
  [{ lat: 48.1578, lon: 11.5853 }, "overpass-leopoldstrasse"],
  [{ lat: 52.5186, lon: 13.3762 }, "overpass-berlin"],
  [{ lat: 55, lon: 7 }, "overpass-north-sea"],
];
/** The answer for Berlin comes late, so that tests can do something in the meantime. */
const LATE = { name: "overpass-berlin", ms: 1500 };
/** A recording also serves for the points around it. */
const REACH_METRES = 500;

const recorded = (name: string) =>
  readFile(
    join(process.cwd(), "test", "fixtures", "location", `${name}.json`),
    "utf8",
  );

/** Serves recorded answers of the services, for tests and for work without them. */
export class RecordedLocationReader implements LocationReader {
  async findAddresses(input: string, near?: LatLon) {
    const text = normalise(input);
    if (text === FAILING) throw new Error("photon: fails for this input");
    const file = ADDRESSES.find(([pattern]) => pattern.test(text))?.[1];
    if (!file) return [];
    return judgeAddresses(input, parsePhoton(await recorded(file)), near);
  }

  async getTownKey(point: LatLon) {
    return (await around(point)).townKey;
  }

  async getFacilities(point: LatLon, options: { exact: boolean }) {
    return facilitiesAround(point, (await around(point)).objects, options);
  }
}

async function around(point: LatLon) {
  const file = SURROUNDINGS.find(
    ([at]) => nearestPoint(point, { type: "point", at }).metres <= REACH_METRES,
  )?.[1];
  if (!file) throw new Error("overpass: nothing recorded for this point");
  if (file === LATE.name) {
    await new Promise((resolve) => setTimeout(resolve, LATE.ms));
  }
  return parseSurroundings(await recorded(file));
}
