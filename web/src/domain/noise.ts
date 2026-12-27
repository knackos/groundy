/** Decibels. `to` is `null` for "`from` and above". */
export type NoiseBand = { from: number; to: number | null };
/** `unmapped`: the official map has no value here, which does not mean that it is quiet. */
export type NoiseLevel =
  /** `withinMetres`: the highest band that close to the point, which has none itself. */
  (NoiseBand & { withinMetres?: number }) | "unmapped" | "unavailable";
export type NoiseKind = "rail" | "road";
/** `day`: the whole day with extra weight for evening and night (LDEN). `night`: LNight. */
export type Noise = { day: NoiseLevel; night: NoiseLevel };

export function higher(bands: NoiseBand[]): NoiseBand | null {
  return bands.reduce<NoiseBand | null>(
    (highest, band) => (highest && highest.from >= band.from ? highest : band),
    null,
  );
}

/**
 * Main routes and cities are mapped separately. If one of them did not answer, the other one could
 * be too low, so there is no level at all.
 */
export function combine(layers: (NoiseBand | null | "failed")[]): NoiseLevel {
  const bands: NoiseBand[] = [];
  for (const layer of layers) {
    if (layer === "failed") return "unavailable";
    if (layer) bands.push(layer);
  }
  return higher(bands) ?? "unmapped";
}

/** The maps often leave out buildings, and the point of an address is inside one. */
const NEARBY_METRES = 10;

/** The level at a point or, only if nothing is mapped there, the highest one right next to it. */
export async function levelAround(
  ask: (withinMetres: number) => Promise<NoiseLevel>,
): Promise<NoiseLevel> {
  const level = await ask(0);
  if (level !== "unmapped") return level;
  const nearby = await ask(NEARBY_METRES);
  return typeof nearby === "string"
    ? nearby
    : { ...nearby, withinMetres: NEARBY_METRES };
}
