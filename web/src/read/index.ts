import { Pool } from "pg";
import { PostgresReader } from "@/db/postgres-reader";
import { LiveLocationReader } from "@/location/live-location-reader";
import { FixtureReader } from "./fixture-reader";
import type { LocationReader } from "./location-reader";
import type { MarketReader } from "./market-reader";
import { RecordedLocationReader } from "./recorded-location-reader";

export type { LocationReader } from "./location-reader";
export type { MarketReader, SeriesView } from "./market-reader";
export type { Place, PlaceHits, RegionView } from "./region";

let pool: Pool | undefined;

/** The only place where the user interface is connected to a data store or to outside services. */
export function getMarketReader(): MarketReader {
  if (process.env.MARKET_DATA === "fixture") return new FixtureReader();

  const connectionString = process.env.DATABASE_READ_URL;
  if (!connectionString) throw new Error("DATABASE_READ_URL is not set");
  if (!pool) {
    pool = new Pool({ connectionString, connectionTimeoutMillis: 5000 });
    // Without a listener, a lost idle connection would end the process.
    pool.on("error", (error) => {
      console.error("database connection lost:", error.message);
    });
  }
  return new PostgresReader(pool);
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
  }));
}
