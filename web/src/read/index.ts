import { Pool } from "pg";
import { PostgresReader } from "@/db/postgres-reader";
import { FixtureReader } from "./fixture-reader";
import type { MarketReader } from "./market-reader";

export type { MarketReader, SeriesView } from "./market-reader";
export type { Place, PlaceHits, RegionView } from "./region";

let pool: Pool | undefined;

/** The only place where the user interface is connected to a data store. */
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
