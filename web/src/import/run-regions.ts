import type { Pool } from "pg";
import { replaceRegions } from "@/db/region-store";
import {
  parseNutsCodes,
  parsePostalCodes,
  parseRegister,
} from "@/sources/register";
import { download } from "./download";
import { withImportLock } from "./lock";

const DESTATIS =
  "https://www.destatis.de/DE/Themen/Laender-Regionen/Regionales/Gemeindeverzeichnis/Administrativ";
/** The street list has 55 MB. */
const TIMEOUT_MS = 300_000;

export const REGION_URLS = {
  register: `${DESTATIS}/Archiv/GV100ADQ/GV100AD4QAktuell.zip?__blob=publicationFile`,
  districts: `${DESTATIS}/04-kreise.xlsx?__blob=publicationFile`,
  streets:
    "https://raw.githubusercontent.com/openpotato/openplzapi.data/main/src/de/osm/streets.csv",
} as const;

/** Loads all places with their postcodes. Changes nothing unless every file is usable. */
export async function runRegions(deps: {
  pool: Pool;
  fetch: typeof fetch;
  retryDelayMs?: number;
}): Promise<{ added: number; closed: number }> {
  return withImportLock(deps.pool, async (client) => {
    const load = (url: string) =>
      download(url, { ...deps, timeoutMs: TIMEOUT_MS });
    const [register, districts, streets] = await Promise.all([
      load(REGION_URLS.register),
      load(REGION_URLS.districts),
      load(REGION_URLS.streets),
    ]);
    return replaceRegions(client, {
      ...parseRegister(register),
      nuts: parseNutsCodes(districts),
      postalCodes: parsePostalCodes(streets),
    });
  });
}
