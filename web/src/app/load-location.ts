import { cache } from "react";
import { addressLabel } from "@/domain/address-query";
import type { Facilities } from "@/domain/facilities";
import { nearestPoint, type LatLon } from "@/domain/geo";
import { getLocationReader } from "@/read";
import { logFailure } from "./log-failure";

export type Precision = "house" | "street" | "map" | "unknown";

export type Located = {
  /** `null` for a point without an address. */
  heading: string | null;
  precision: Precision;
  missingNumber?: string;
};

/** Farther away, the point of a link does not belong to its address. */
const SAME_PLACE_METRES = 50;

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
          SAME_PLACE_METRES,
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

/** `undefined` if the source is not available. */
export const loadFacilities = cache(async function loadFacilities(
  at: LatLon,
  exact: boolean,
): Promise<Facilities | undefined> {
  try {
    return await getLocationReader().getFacilities(at, { exact });
  } catch (error) {
    logFailure("could not read the surroundings of a point", error);
    return undefined;
  }
});
