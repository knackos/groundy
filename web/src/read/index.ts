import { Pool } from "pg";
import { readClimate } from "@/db/climate-store";
import { PostgresReader } from "@/db/postgres-reader";
import { LiveLocationReader } from "@/location/live-location-reader";
import { FixtureReader } from "./fixture-reader";
import type { LocationReader } from "./location-reader";
import type { MarketReader } from "./market-reader";
import { RecordedLocationReader } from "./recorded-location-reader";

export type { Climate, ClimateValue, LocationReader } from "./location-reader";
export type { MarketReader, SeriesView } from "./market-reader";
export type { Place, PlaceHits, RegionView } from "./region";

let pool: Pool | undefined;

function getPool(): Pool {
  const connectionString = process.env.DATABASE_READ_URL;
  if (!connectionString) throw new Error("DATABASE_READ_URL is not set");
  if (!pool) {
    pool = new Pool({ connectionString, connectionTimeoutMillis: 5000 });
    // Without a listener, a lost idle connection would end the process.
    pool.on("error", (error) => {
      console.error("database connection lost:", error.message);
    });
  }
  return pool;
}

/** The only place where the user interface is connected to a data store or to outside services. */
export function getMarketReader(): MarketReader {
  if (process.env.MARKET_DATA === "fixture") return new FixtureReader();
  return new PostgresReader(getPool());
}

let locationReader: LocationReader | undefined;

export function getLocationReader(): LocationReader {
  if (process.env.MARKET_DATA === "fixture") {
    return new RecordedLocationReader();
  }
  return (locationReader ??= new LiveLocationReader({
    fetch,
    addressSearchUrl:
      process.env.ADDRESS_SEARCH_URL || "https://photon.komoot.io/api/",
    overpassUrl:
      process.env.OVERPASS_URL || "https://overpass-api.de/api/interpreter",
    noiseUrl:
      process.env.NOISE_URL ||
      "https://datahub.uba.de/server/rest/services/VeLa/LK/MapServer",
    // Connects only when needed: addresses and facilities work without a database.
    readClimate: async (point) => readClimate(getPool(), point),
    log: (error) => {
      const reason = error instanceof Error ? error.message : "unknown reason";
      console.error(`could not read the noise at a point: ${reason}`);
    },
  }));
}
