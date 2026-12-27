import type { LatLon } from "@/domain/geo";

const MAP_HOST = "https://sgx.geodatenzentrum.de";
const METRES_PER_DEGREE = 111_195;
const CORNERS = 64;

/** The official map of Germany in quiet colours, so that our markers stand out. */
export function styleUrl(dark: boolean): string {
  const name = dark ? "bm_web_drk" : "bm_web_gry";
  return `${MAP_HOST}/gdz_basemapde_vektor/styles/${name}.json`;
}

export const mapColour = (dark: boolean) => (dark ? "#84b9f3" : "#1b64be");

/** A closed ring of points around `center`. */
export function circle(center: LatLon, metres: number): LatLon[] {
  const lat = metres / METRES_PER_DEGREE;
  const lon = lat / Math.cos((center.lat * Math.PI) / 180);
  return Array.from({ length: CORNERS + 1 }, (_, corner) => {
    const angle = ((corner % CORNERS) / CORNERS) * 2 * Math.PI;
    return {
      lat: center.lat + lat * Math.sin(angle),
      lon: center.lon + lon * Math.cos(angle),
    };
  });
}
