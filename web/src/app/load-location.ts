import { cache } from "react";
import { addressLabel } from "@/domain/address-query";
import type { Facilities } from "@/domain/facilities";
import { nearestPoint, type LatLon } from "@/domain/geo";
import type { Noise, NoiseKind } from "@/domain/noise";
import { getLocationReader, type Climate } from "@/read";
import { logFailure } from "./log-failure";

export type Precision = "house" | "street" | "map" | "unknown";

export type Located = {
  /** `null` for a point without an address. */
  heading: string | null;
  precision: Precision;
  missingNumber?: string;
};

/**
 * Farther away, the point of a link does not belong to its address. A long street has many entries,
 * and which of them is found depends on how it was searched for.
 */
const REACH_METRES = { house: 50, street: 500 };

/**
 * Looks the address of a link up again. Anyone can edit a link, so it cannot vouch for itself that
 * the point is exact.
 */
export const locate = cache(async function locate(
  at: LatLon,
  address?: string,
): Promise<Located> {
  if (!address) return { heading: null, precision: "map" };
  try {
    const hits = await getLocationReader().findAddresses(address, at);
    const hit = hits.find(
      (candidate) =>
        candidate.matches &&
        nearestPoint(at, { type: "point", at: candidate.at }).metres <=
          REACH_METRES[candidate.precision],
    );
    if (hit) {
      const { precision, missingNumber } = hit;
      return {
        heading: addressLabel({ ...hit, missingNumber: undefined }),
        precision,
        missingNumber,
      };
    }
  } catch (error) {
    logFailure("could not look up an address", error);
  }
  return { heading: address, precision: "unknown" };
});

/** `null` outside Germany, `undefined` if the source is not available. */
export const loadTownKey = cache(async function loadTownKey(
  at: LatLon,
): Promise<string | null | undefined> {
  try {
    return await getLocationReader().getTownKey(at);
  } catch (error) {
    logFailure("could not find the town of a point", error);
    return undefined;
  }
});

/**
 * What is around a point: `null` outside Germany, `undefined` if the source is not available. A
 * building at the point is left out only if the address is known to the house.
 */
export const loadFacilities = cache(async function loadFacilities(
  at: LatLon,
  address?: string,
): Promise<Facilities | null | undefined> {
  const [{ precision }, townKey] = await Promise.all([
    locate(at, address),
    loadTownKey(at),
  ]);
  if (townKey === null) return null;
  // The source was already asked for the town. Asking again right away would only repeat a failure.
  if (townKey === undefined) return undefined;
  try {
    const exact = precision === "house";
    return await getLocationReader().getFacilities(at, { exact });
  } catch (error) {
    logFailure("could not read the surroundings of a point", error);
    return undefined;
  }
});

/** Empty if the source is not available. */
export const loadClimate = cache(async function loadClimate(
  at: LatLon,
): Promise<Climate> {
  try {
    return await getLocationReader().getClimate(at);
  } catch (error) {
    logFailure("could not read the climate at a point", error);
    return {};
  }
});

/** Without JavaScript the whole page waits for the noise maps, which can be very slow. */
export const PATIENCE_MS = 8000;

/** The source can take 25 seconds. After `withinMs` its answer no longer counts. */
export const loadNoise = cache(async function loadNoise(
  at: LatLon,
  kind: NoiseKind,
  withinMs?: number,
): Promise<Noise> {
  const none: Noise = { day: "unavailable", night: "unavailable" };
  const noise = getLocationReader()
    .getNoise(at, kind)
    .catch((error: unknown) => {
      logFailure("could not read the noise at a point", error);
      return none;
    });
  return withinMs === undefined ? noise : within(withinMs, noise, none);
});

/** Does not wait long: without an answer the point counts as one in Germany. */
export const isAbroad = cache(async function isAbroad(
  at: LatLon,
): Promise<boolean> {
  const townKey = await within(3000, loadTownKey(at), undefined);
  return townKey === null;
});

/** The result, or `late` if it takes longer than `ms`. */
async function within<T>(ms: number, result: Promise<T>, late: T): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<T>((resolve) => {
    timer = setTimeout(() => {
      resolve(late);
    }, ms);
  });
  try {
    return await Promise.race([result, limit]);
  } finally {
    clearTimeout(timer);
  }
}
