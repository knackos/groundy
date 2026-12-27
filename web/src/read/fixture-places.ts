import { normalise } from "@/domain/place-name";
import { parsePlaceQuery } from "@/domain/place-query";
import type { RegionPoints } from "@/sources/format";
import type { RegionalDefinition } from "@/sources/regional-catalogue";
import {
  parseNutsCodes,
  parsePostalCodes,
  parseRegister,
  STATE_NUTS,
  type RegisterRegion,
} from "@/sources/register";
import {
  recordedFile,
  recordedRegional,
  registerZip,
} from "./recorded-regional";
import {
  MAX_HITS,
  type Place,
  type PlaceHits,
  type RegionView,
} from "./region";

const COUNTRY: RegionView = {
  key: "DE",
  name: "Deutschland",
  level: "country",
};

/** The places of the shortened register. Read once, as nothing in it changes. */
const places = once(() => {
  const { regions } = parseRegister(registerZip());
  const byKey = new Map<string, RegisterRegion>(
    regions.map((region) => [region.key, region]),
  );
  const postalCodes = parsePostalCodes(recordedFile("streets.csv"));
  const nuts = parseNutsCodes(recordedFile("districts.xlsx"));
  return { regions, byKey, postalCodes, nuts };
});

const view = ({ key, name, level }: RegisterRegion): RegionView => ({
  key,
  name,
  level,
});

export function findRegion(key: string): RegionView | null {
  if (key === COUNTRY.key) return COUNTRY;
  const region = places().byKey.get(key);
  return region ? view(region) : null;
}

export function findPlace(key: string): Place | null {
  const { byKey } = places();
  const municipality = byKey.get(key);
  const district = byKey.get(municipality?.parentKey ?? "");
  const state = byKey.get(district?.parentKey ?? "");
  if (!municipality || !district || !state) return null;
  return {
    municipality: view(municipality),
    district: view(district),
    state: view(state),
    country: COUNTRY,
  };
}

export function searchFixturePlaces(input: string): PlaceHits {
  const query = parsePlaceQuery(input);
  if (!query) return { hits: [], more: false };
  const { regions, postalCodes } = places();
  const { postalCode, words } = query;
  const text = words.join(" ");
  const named = (region: RegisterRegion) =>
    words.every((word) => ` ${normalise(region.name)}`.includes(` ${word}`));

  const found = regions
    .filter((region) => region.level === "municipality")
    .filter((region) => {
      if (postalCode) {
        return (
          region.postalCode === postalCode ||
          postalCodes.some(
            (pair) =>
              pair.postalCode === postalCode && pair.regionKey === region.key,
          )
        );
      }
      const state = findPlace(region.key)?.state.name ?? "";
      return named(region) || normalise(state) === text;
    })
    .toSorted(
      (a, b) =>
        Number(normalise(b.name) === text) -
          Number(normalise(a.name) === text) ||
        (b.inhabitants ?? 0) - (a.inhabitants ?? 0),
    );
  const matches = postalCode && found.some(named) ? found.filter(named) : found;
  return {
    hits: matches.slice(0, MAX_HITS).map(({ key, name }) => {
      const place = findPlace(key);
      return {
        key,
        name,
        district: place?.district.name ?? "",
        state: place?.state.name ?? "",
      };
    }),
    more: matches.length > MAX_HITS,
  };
}

/** The recorded values of one region, put together like the import does it. */
export function recordedPoints(
  definition: RegionalDefinition,
  regionKey: string,
): RegionPoints["points"] {
  const code =
    definition.regionCode === "official" || regionKey === COUNTRY.key
      ? regionKey
      : (STATE_NUTS[regionKey] ?? places().nuts.get(regionKey));
  const bodies = definition.urls.flatMap((url) => recordedRegional(url) ?? []);
  const series = definition.parse(bodies).find(({ region }) => region === code);
  if (!series) return [];

  const { current } = definition;
  const body = current && recordedRegional(current.url(series.name ?? ""));
  const end = series.points.at(-1)?.period ?? "";
  const later = body
    ? current.parse(body).filter(({ period }) => period > end)
    : [];
  return [...series.points, ...later];
}

function once<T>(create: () => T): () => T {
  let value: T | undefined;
  return () => (value ??= create());
}
