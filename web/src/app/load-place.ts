import { cache } from "react";
import { getMarketReader, type Place } from "@/read";

/** `null` if there is no such place, `undefined` if places cannot be read at the moment. */
export const loadPlace = cache(async function loadPlace(
  key: string,
): Promise<Place | null | undefined> {
  if (!/^\d{8}$/.test(key)) return null;
  try {
    return await getMarketReader().getPlace(key);
  } catch (error) {
    console.error(`could not read place ${key}:`, error);
    return undefined;
  }
});
