import type { AddressHit } from "@/domain/address-query";
import {
  isWholePlace,
  parsePlaceQuery,
  splitState,
} from "@/domain/place-query";
import { getLocationReader, getMarketReader, type PlaceHits } from "@/read";
import { logFailure } from "../log-failure";

export type Found = {
  /** `null` if places cannot be read at the moment. */
  places: PlaceHits | null;
  /** `null` if the address search does not answer, `undefined` if it was not needed. */
  addresses?: AddressHit[] | null;
};

/** Looks in our own register first and asks for addresses only if the input is more than a place. */
export async function find(query: string): Promise<Found> {
  const places = await findPlaces(query);
  if (places && isWholePlace(query, places.hits)) return { places };
  return { places, addresses: await findAddresses(query) };
}

/** The one place or address that was clearly meant, if there is one. */
export function onlyHit(
  query: string,
  { places, addresses }: Found,
): { placeKey: string } | { address: AddressHit } | null {
  if (addresses === undefined) {
    const [only, ...others] = places?.hits ?? [];
    return only && others.length === 0 ? { placeKey: only.key } : null;
  }
  // Next to a postcode, places are found without their name being entered.
  const named =
    (places?.hits.length ?? 0) > 0 && !parsePlaceQuery(query)?.postalCode;
  const [only, ...others] = (addresses ?? []).filter((hit) => hit.matches);
  return only && others.length === 0 && !named ? { address: only } : null;
}

async function findPlaces(query: string): Promise<PlaceHits | null> {
  try {
    const reader = getMarketReader();
    const places = await reader.searchPlaces(query);
    const split = splitState(query);
    if (places.hits.length > 0 || !split) return places;
    const { hits, more } = await reader.searchPlaces(split.rest);
    return { hits: hits.filter(({ state }) => state === split.state), more };
  } catch (error) {
    logFailure("could not search places", error);
    return null;
  }
}

async function findAddresses(query: string): Promise<AddressHit[] | null> {
  try {
    return await getLocationReader().findAddresses(query);
  } catch (error) {
    logFailure("could not search addresses", error);
    return null;
  }
}
