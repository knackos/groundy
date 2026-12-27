import { strToU8 } from "fflate";
import type { Pool } from "pg";
import { REGION_URLS, runRegions } from "@/import/run-regions";
import {
  recordedFile,
  recordedRegional,
  registerZip,
} from "@/read/recorded-regional";
import { STATE_NAMES, STATE_NUTS } from "@/sources/register";

export { editionZip, registerZip } from "@/read/recorded-regional";

export const HTML = strToU8("<!doctype html><html>Captcha</html>");

export const fixtureBytes = (name: string): Uint8Array =>
  recordedFile(name.replace("regional/", ""));

export function regionalBody(url: string): Uint8Array {
  const body = recordedRegional(url);
  if (!body) throw new Error(`no recorded answer for ${url}`);
  return body;
}

/** Loads the shortened register, and the states it lacks, because the recorded answers have all. */
export async function loadPlaces(pool: Pool) {
  const files: Record<string, Uint8Array> = {
    [REGION_URLS.register]: registerZip(),
    [REGION_URLS.districts]: recordedFile("districts.xlsx"),
    [REGION_URLS.streets]: recordedFile("streets.csv"),
  };
  await runRegions({
    pool,
    fetch: (url) =>
      Promise.resolve(new Response(files[url as string]?.slice() ?? null)),
  });
  await pool.query(
    `insert into market.region (official_key, level, name, nuts_code, valid_from)
     select key, 'state', name, code, '2025-12-31'
     from unnest($1::text[], $2::text[], $3::text[]) as t (name, key, code)
     where not exists (select 1 from market.region where official_key = key)`,
    [
      Object.keys(STATE_NAMES),
      Object.values(STATE_NAMES),
      Object.values(STATE_NAMES).map((key) => STATE_NUTS[key]),
    ],
  );
}
