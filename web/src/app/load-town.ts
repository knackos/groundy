import type { LatLon } from "@/domain/geo";
import type { Place } from "@/read";
import { loadTownKey } from "./load-location";
import { loadPlace } from "./load-place";

export type Town = { key: string; name: string; place: Place };

/** `null` if the point has no known town, `undefined` if that cannot be found out at the moment. */
export async function loadTown(at: LatLon): Promise<Town | null | undefined> {
  const key = await loadTownKey(at);
  if (!key) return key === null ? null : undefined;
  const place = await loadPlace(key);
  if (!place) return place;
  // The register writes "Kiel, Landeshauptstadt".
  const [name = ""] = place.municipality.name.split(", ");
  return { key: place.municipality.key, name, place };
}
