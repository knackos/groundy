import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { judgeAddresses } from "@/domain/address-query";
import { facilitiesAround } from "@/domain/facilities";
import { nearestPoint, type LatLon } from "@/domain/geo";
import {
  combine,
  levelAround,
  type Noise,
  type NoiseKind,
} from "@/domain/noise";
import { normalise } from "@/domain/place-name";
import { parseSurroundings } from "@/sources/overpass";
import { parsePhoton } from "@/sources/photon";
import {
  NOISE_LAYERS,
  parseNoise,
  type NoisePeriod,
} from "@/sources/uba-noise";
import type { Climate, LocationReader } from "./location-reader";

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
/**
 * Points with recorded climate and noise. The coast is made up and has only the climate, Hamburg
 * has only the noise.
 */
const ENVIRONMENT: [LatLon, string][] = [
  [{ lat: 48.1402, lon: 11.56 }, "munich"],
  [{ lat: 48.1578, lon: 11.5853 }, "leopoldstrasse"],
  [{ lat: 52.5186, lon: 13.3762 }, "berlin"],
  [{ lat: 54.18, lon: 12.08 }, "coast"],
  [{ lat: 53.56081, lon: 9.95616 }, "hamburg"],
];
/** The answer for Berlin comes late, so that tests can do something in the meantime. */
const LATE = { name: "overpass-berlin", ms: 1500 };
/** So does the noise in Hamburg. */
const LATE_NOISE = { name: "hamburg", ms: 1500 };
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

  async getClimate(point: LatLon): Promise<Climate> {
    const all = JSON.parse(await recorded("climate")) as Record<
      string,
      Climate
    >;
    return all[nameOf(point, ENVIRONMENT) ?? ""] ?? {};
  }

  async getNoise(point: LatLon, kind: NoiseKind): Promise<Noise> {
    const name = nameOf(point, ENVIRONMENT);
    if (!name) throw new Error("uba: nothing recorded for this point");
    if (name === LATE_NOISE.name) {
      await new Promise((resolve) => setTimeout(resolve, LATE_NOISE.ms));
    }
    const layers = JSON.parse(await recorded(`noise-${name}`)) as Record<
      string,
      unknown
    > & { within10?: Record<string, unknown> };
    const level = (period: NoisePeriod) =>
      levelAround((withinMetres) => {
        const answers = withinMetres > 0 ? layers.within10 : layers;
        const found = NOISE_LAYERS[kind][period].map((layer) => {
          try {
            return parseNoise(JSON.stringify(answers?.[layer]), period);
          } catch {
            return "failed";
          }
        });
        return Promise.resolve(combine(found));
      });
    const [day, night] = await Promise.all([level("day"), level("night")]);
    return { day, night };
  }
}

const nameOf = (point: LatLon, recordings: [LatLon, string][]) =>
  recordings.find(
    ([at]) => nearestPoint(point, { type: "point", at }).metres <= REACH_METRES,
  )?.[1];

async function around(point: LatLon) {
  const file = nameOf(point, SURROUNDINGS);
  if (!file) throw new Error("overpass: nothing recorded for this point");
  if (file === LATE.name) {
    await new Promise((resolve) => setTimeout(resolve, LATE.ms));
  }
  return parseSurroundings(await recorded(file));
}
