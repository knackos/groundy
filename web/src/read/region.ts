export type RegionLevel = "country" | "state" | "district" | "municipality";

export type RegionView = { key: string; name: string; level: RegionLevel };

/** A municipality with the regions it belongs to. */
export type Place = {
  municipality: RegionView;
  district: RegionView;
  state: RegionView;
  country: RegionView;
};

/** District and state tell places of the same name apart. */
export type PlaceHit = {
  key: string;
  name: string;
  district: string;
  state: string;
};

export type PlaceHits = { hits: PlaceHit[]; more: boolean };

export const MAX_HITS = 20;
