import { getTranslations } from "next-intl/server";
import {
  indicateClimate,
  indicateFacilities,
  indicateNoise,
  type JudgedSeries,
} from "@/components/indications";
import type { PlaceLevel } from "@/components/place-levels";
import type { Figure } from "@/components/results";
import { RADIUS_METRES } from "@/domain/facilities";
import type { LatLon } from "@/domain/geo";
import type { Noise, NoiseKind } from "@/domain/noise";
import type { SeriesView } from "@/read";
import type { IndicatorKey, RegionalIndicator } from "@/sources/catalogue";
import {
  isAbroad,
  loadClimate,
  loadFacilities,
  loadNoise,
  PATIENCE_MS,
} from "./load-location";
import { loadPlaceRows, PLACE_INDICATORS } from "./load-place-rows";
import { loadSeries } from "./load-series";

export const CLIMATE = ["sun", "precipitation", "wind"] as const;
export const NOISE = ["rail", "road"] as const;

const judgedSeries = ({
  indicator,
  points,
  flatThreshold,
}: SeriesView): JudgedSeries => ({ indicator, points, flatThreshold });

const toFigure = (name: string, series: SeriesView | null): Figure =>
  series ? { name, series: judgedSeries(series) } : { name, mark: null };

export async function marketFigures(
  indicators: readonly IndicatorKey[],
): Promise<Figure[]> {
  const t = await getTranslations("indicators");
  return Promise.all(
    indicators.map(async (key) => toFigure(t(key), await loadSeries(key))),
  );
}

export async function townFigures(levels: PlaceLevel[]): Promise<Figure[]> {
  const t = await getTranslations("indicators");
  return Promise.all(
    PLACE_INDICATORS.map(async (key) =>
      toFigure(t(key), (await closest(key, levels))?.series ?? null),
    ),
  );
}

/** The most local level that has a value. */
export async function closest(
  indicator: RegionalIndicator,
  levels: PlaceLevel[],
) {
  const rows = await loadPlaceRows(indicator, levels);
  return rows.find((row) => row.series);
}

/** Without the noise, which can be much slower. Nothing outside Germany. */
export async function surroundingFigures(
  at: LatLon,
  address?: string,
): Promise<Figure[]> {
  const [facilities, climate, t] = await Promise.all([
    loadFacilities(at, address),
    loadClimate(at),
    getTranslations(),
  ]);
  if (facilities === null) return [];
  const around = facilities ? indicateFacilities(facilities) : { mark: null };
  return [
    ...(around
      ? [
          {
            name: t("location.around", { metres: RADIUS_METRES }),
            mark: around.mark,
          },
        ]
      : []),
    ...CLIMATE.map((kind) => ({
      name: t(`environment.names.${kind}`),
      mark: indicateClimate(kind, climate[kind]).mark,
    })),
  ];
}

export async function noiseFigures(
  at: LatLon,
  complete: boolean,
): Promise<Figure[]> {
  const t = await getTranslations("environment.names");
  const all = await Promise.all(
    NOISE.map(async (kind) => {
      const noise = await noiseAt(at, kind, complete);
      return noise ? [{ name: t(kind), mark: indicateNoise(noise).mark }] : [];
    }),
  );
  return all.flat();
}

/** `null` outside Germany. */
export async function noiseAt(
  at: LatLon,
  kind: NoiseKind,
  complete: boolean,
): Promise<Noise | null> {
  if (await isAbroad(at)) return null;
  return loadNoise(at, kind, complete ? PATIENCE_MS : undefined);
}
