import type { AddressHit } from "@/domain/address-query";
import type { Facilities } from "@/domain/facilities";
import type { LatLon } from "@/domain/geo";
import type { Noise, NoiseKind } from "@/domain/noise";

/** The mean of the years `from` to `to`: sun in kWh/m² and precipitation in mm per year, wind in m/s. */
export type ClimateValue = {
  /** `null` if the source has no value at the point or close to it. */
  value: number | null;
  /** Of all cells in Germany. */
  average: number;
  from: number;
  to: number;
  /** Set if the value is that of a neighbouring cell. */
  metresAway?: number;
};
/** A missing key: not loaded. */
export type Climate = Partial<
  Record<"sun" | "precipitation" | "wind", ClimateValue>
>;

/**
 * The only way for the user interface to get data about a point. Every method can fail on its own.
 * Nothing that passes through here is stored or logged.
 */
export interface LocationReader {
  /** Matching addresses first. Of several entries for one address, the one closest to `near`. */
  findAddresses(input: string, near?: LatLon): Promise<AddressHit[]>;
  /** Official key of the municipality, or of its district if that is all there is. `null` outside Germany. */
  getTownKey(point: LatLon): Promise<string | null>;
  /** `exact`: the point is known to the house. */
  getFacilities(
    point: LatLon,
    options: { exact: boolean },
  ): Promise<Facilities>;
  getClimate(point: LatLon): Promise<Climate>;
  /** A failure of the source does not reject: day and night each say whether they are available. */
  getNoise(point: LatLon, kind: NoiseKind): Promise<Noise>;
}
