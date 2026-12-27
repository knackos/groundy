import { z } from "zod";
import type { LatLon } from "@/domain/geo";
import {
  higher,
  type Noise,
  type NoiseBand,
  type NoiseKind,
} from "@/domain/noise";
import { parseJsonBody, SourceFormatError } from "./format";

export type NoisePeriod = keyof Noise;

/** The layer for main routes, then the one for cities with more than 100,000 inhabitants. */
export const NOISE_LAYERS: Record<
  NoiseKind,
  Record<NoisePeriod, [number, number]>
> = {
  road: { day: [4110, 4210], night: [4120, 4220] },
  rail: { day: [5110, 5210], night: [5120, 5220] },
};

/** All that exist. Anything else is an error, never a guess. */
const BANDS: Record<NoisePeriod, Record<string, NoiseBand>> = {
  day: {
    Lden5559: { from: 55, to: 59 },
    Lden6064: { from: 60, to: 64 },
    Lden6569: { from: 65, to: 69 },
    Lden7074: { from: 70, to: 74 },
    LdenGreaterThan75: { from: 75, to: null },
  },
  night: {
    Lnight5054: { from: 50, to: 54 },
    Lnight5559: { from: 55, to: 59 },
    Lnight6064: { from: 60, to: 64 },
    Lnight6569: { from: 65, to: 69 },
    LnightGreaterThan70: { from: 70, to: null },
  },
};

const answerSchema = z.object({
  // The service reports its own failures with status 200.
  error: z.undefined().optional(),
  features: z.array(
    z.object({ attributes: z.object({ category: z.string() }) }),
  ),
});

/** The body of a request to a layer, so that the point does not appear in an address. */
export const noiseRequest = ({ lat, lon }: LatLon, withinMetres = 0) =>
  new URLSearchParams({
    geometry: `${lon.toFixed(6)},${lat.toFixed(6)}`,
    geometryType: "esriGeometryPoint",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "category",
    returnGeometry: "false",
    f: "json",
    ...(withinMetres > 0 && {
      distance: `${withinMetres}`,
      units: "esriSRUnit_Meter",
    }),
  });

/** `null` if nothing is mapped at the point. */
export function parseNoise(
  body: string,
  period: NoisePeriod,
): NoiseBand | null {
  const parsed = answerSchema.safeParse(parseJsonBody(body));
  if (!parsed.success) {
    throw new SourceFormatError("the answer has an unexpected form");
  }
  return higher(
    parsed.data.features.map(({ attributes: { category } }) => {
      const band = BANDS[period][category];
      if (!band) throw new SourceFormatError("the answer has an unknown band");
      return band;
    }),
  );
}
