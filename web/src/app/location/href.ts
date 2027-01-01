import { MAX_INPUT } from "@/domain/address-query";
import type { LatLon } from "@/domain/geo";

/** A box around Germany. Whether a point is in Germany is known only after asking for its town. */
const SOUTH = 47.2;
const NORTH = 55.1;
const WEST = 5.8;
const EAST = 15.1;

/** The overview of a point. Without an address, the point was chosen on the map. */
export const locationHref = (at: LatLon, address?: string) =>
  `/location?${query(at, address)}`;

/** The same point with map, facilities and environment. */
export const locationDetailsHref = (at: LatLon, address?: string) =>
  `/location/details?${query(at, address)}`;

function query({ lat, lon }: LatLon, address?: string): string {
  const params = new URLSearchParams({
    lat: lat.toFixed(5),
    lon: lon.toFixed(5),
    ...(address && { address }),
  });
  return params.toString();
}

/** `null` if there is no point in or near Germany. Anyone can edit a link, so nothing in it is trusted. */
export function parseLocation(
  params: Record<string, string | string[] | undefined>,
): { at: LatLon; address?: string } | null {
  const first = (name: string) => [params[name]].flat()[0] ?? "";
  const lat = toNumber(first("lat"));
  const lon = toNumber(first("lon"));
  if (!(lat >= SOUTH && lat <= NORTH && lon >= WEST && lon <= EAST)) {
    return null;
  }
  const address = first("address").trim().slice(0, MAX_INPUT);
  return { at: { lat, lon }, ...(address && { address }) };
}

const toNumber = (text: string) =>
  /^\d+(\.\d+)?$/.test(text) ? Number(text) : NaN;
