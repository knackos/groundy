import type { PoolClient } from "pg";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import {
  parseNutsCodes,
  parsePostalCodes,
  parseRegister,
} from "@/sources/register";
import { startTestDatabase } from "../../test/postgres";
import { fixtureBytes, registerZip } from "../../test/regional-fixtures";
import { replaceRegions } from "./region-store";
import { ensureSeries } from "./series-store";

let db: Awaited<ReturnType<typeof startTestDatabase>>;
let client: PoolClient;

beforeAll(async () => {
  db = await startTestDatabase();
  client = await db.admin.connect();
}, 180_000);
afterAll(async () => {
  client?.release();
  await db?.stop();
});
beforeEach(async () => {
  await client.query(
    `truncate market.observation, market.series, market.import_run, market.region_postal_code
     restart identity cascade`,
  );
  await client.query("delete from market.region where level <> 'country'");
});

const INPUT = {
  ...parseRegister(registerZip()),
  nuts: parseNutsCodes(fixtureBytes("regional/districts.xlsx")),
  postalCodes: parsePostalCodes(fixtureBytes("regional/streets.csv")),
};
const LATER = "2026-03-31";
const without = (key: string) =>
  INPUT.regions.filter((region) => region.key !== key);

async function region(key: string) {
  const { rows } = await client.query<Record<string, unknown>>(
    `select r.name, r.search_name, r.nuts_code, r.inhabitants, p.official_key as parent,
       r.valid_to::text as valid_to
     from market.region r left join market.region p on p.id = r.parent_id
     where r.official_key = $1`,
    [key],
  );
  return rows;
}

async function placesOf(postalCode: string): Promise<string[]> {
  const { rows } = await client.query<{ key: string }>(
    `select r.official_key as key from market.region_postal_code c
     join market.region r on r.id = c.region_id where c.postal_code = $1 order by 1`,
    [postalCode],
  );
  return rows.map((row) => row.key);
}

test("stores places with parent, search name and NUTS code", async () => {
  expect(await replaceRegions(client, INPUT)).toEqual({ added: 45, closed: 0 });
  expect(await region("09162000")).toEqual([
    {
      name: "München, Landeshauptstadt",
      search_name: "muenchen landeshauptstadt",
      nuts_code: null,
      inhabitants: 1_505_005,
      parent: "09162",
      valid_to: null,
    },
  ]);
  expect(await region("09162")).toMatchObject([
    { nuts_code: "DE212", parent: "09" },
  ]);
  expect(await region("09")).toMatchObject([
    { nuts_code: "DE2", parent: "DE" },
  ]);
  expect(await region("DE")).toMatchObject([{ nuts_code: "DE" }]);
});

test("joins the postcodes of both sources and skips unknown places", async () => {
  await replaceRegions(client, INPUT);
  expect(await placesOf("80331")).toEqual(["09162000"]);
  expect(await placesOf("80313")).toEqual(["09162000"]); // only in the register
  expect(await placesOf("01945")).toHaveLength(11);
  expect(await placesOf("93051")).toEqual([]); // Regensburg is not in the shortened register
});

test("storing the same places again changes nothing", async () => {
  await replaceRegions(client, INPUT);
  expect(await replaceRegions(client, INPUT)).toEqual({ added: 0, closed: 0 });
  expect(await region("09162000")).toHaveLength(1);
});

test("a changed name updates the place", async () => {
  await replaceRegions(client, INPUT);
  const regions = INPUT.regions.map((r) =>
    r.key === "01002000" ? { ...r, name: "Kiel am Meer" } : r,
  );
  await replaceRegions(client, { ...INPUT, asOf: LATER, regions });
  expect(await region("01002000")).toMatchObject([
    { name: "Kiel am Meer", search_name: "kiel am meer" },
  ]);
});

test("a place that no longer exists is closed and keeps its values", async () => {
  await replaceRegions(client, INPUT);
  await ensureSeries(client, {
    indicator: "population",
    regionKey: "01002000",
    source: "eurostat",
    frequency: "year",
  });
  expect(
    await replaceRegions(client, {
      ...INPUT,
      asOf: LATER,
      regions: without("01002000"),
    }),
  ).toEqual({ added: 0, closed: 1 });
  expect(await region("01002000")).toMatchObject([{ valid_to: LATER }]);
  const { rows } = await client.query("select id from market.series");
  expect(rows).toHaveLength(1);
});

test("a register with many places missing is refused as a whole", async () => {
  await replaceRegions(client, INPUT);
  await expect(
    replaceRegions(client, {
      ...INPUT,
      asOf: LATER,
      regions: INPUT.regions.filter((r) => !r.key.startsWith("09")),
      postalCodes: [],
    }),
  ).rejects.toThrow(/would close/);
  expect(await region("09162000")).toMatchObject([{ valid_to: null }]);
  expect(await placesOf("80331")).toEqual(["09162000"]);
});
