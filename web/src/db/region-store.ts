import type { PoolClient } from "pg";
import { normalise } from "@/domain/place-name";
import { inTransaction } from "./transaction";
import {
  STATE_NUTS,
  type PostalCode,
  type RegisterRegion,
} from "@/sources/register";

/** Mergers close a handful of places per year. More than this share points to a broken file. */
const MAX_CLOSED_SHARE = 0.05;
/** A complete street list hardly shrinks between two runs. */
const MAX_LOST_POSTCODES_SHARE = 0.05;

/**
 * Brings places and postcodes in line with the given register, completely or not at all.
 * Places that no longer exist are closed, not deleted, and keep their values.
 */
export async function replaceRegions(
  client: PoolClient,
  input: {
    asOf: string;
    regions: RegisterRegion[];
    nuts: Map<string, string>;
    postalCodes: PostalCode[];
  },
): Promise<{ added: number; closed: number }> {
  return inTransaction(client, async () => {
    const closed = await closeMissing(client, input);
    const added = await upsert(client, input);
    await linkParents(client, input.regions);
    await replacePostalCodes(client, input);
    return { added, closed };
  });
}

async function closeMissing(
  client: PoolClient,
  { asOf, regions }: { asOf: string; regions: RegisterRegion[] },
): Promise<number> {
  const open = await client.query<{ id: string; key: string }>(
    `select id, official_key as key from market.region
     where valid_to is null and level in ('state', 'district', 'municipality')`,
  );
  const known = new Set(regions.map((region) => region.key));
  const missing = open.rows.filter((row) => !known.has(row.key));
  if (missing.length > open.rows.length * MAX_CLOSED_SHARE) {
    throw new Error(
      `the register would close ${missing.length} of ${open.rows.length} places`,
    );
  }
  await client.query(
    "update market.region set valid_to = $1 where id = any($2::bigint[])",
    [asOf, missing.map((row) => row.id)],
  );
  return missing.length;
}

async function upsert(
  client: PoolClient,
  {
    asOf,
    regions,
    nuts,
  }: { asOf: string; regions: RegisterRegion[]; nuts: Map<string, string> },
): Promise<number> {
  const { rows } = await client.query<{ added: number }>(
    `with new as (
       select * from unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::integer[])
         as t (official_key, level, name, search_name, nuts_code, inhabitants)
     ), written as (
       insert into market.region
         (official_key, level, name, search_name, nuts_code, inhabitants, valid_from)
       select official_key, level, name, search_name, nuts_code, inhabitants, $1::date from new
       on conflict (level, official_key) where valid_to is null do update set
         name = excluded.name, search_name = excluded.search_name,
         nuts_code = excluded.nuts_code, inhabitants = excluded.inhabitants
       returning xmax = 0 as inserted
     )
     select count(*) filter (where inserted)::integer as added from written`,
    [
      asOf,
      regions.map((region) => region.key),
      regions.map((region) => region.level),
      regions.map((region) => region.name),
      regions.map((region) => normalise(region.name)),
      regions.map(
        (region) => nuts.get(region.key) ?? STATE_NUTS[region.key] ?? null,
      ),
      regions.map((region) => region.inhabitants),
    ],
  );
  return rows[0]?.added ?? 0;
}

async function linkParents(client: PoolClient, regions: RegisterRegion[]) {
  const { rowCount } = await client.query(
    `update market.region child set parent_id = parent.id
     from unnest($1::text[], $2::text[]) as link (child_key, parent_key)
     join market.region parent
       on parent.official_key = link.parent_key and parent.valid_to is null
     where child.official_key = link.child_key and child.valid_to is null`,
    [
      regions.map((region) => region.key),
      regions.map((region) => region.parentKey),
    ],
  );
  if (rowCount !== regions.length) {
    throw new Error(
      `${regions.length - (rowCount ?? 0)} places have no parent region`,
    );
  }
}

async function replacePostalCodes(
  client: PoolClient,
  {
    regions,
    postalCodes,
  }: { regions: RegisterRegion[]; postalCodes: PostalCode[] },
) {
  // Every place has streets, so fewer pairs than places mean a list that was cut off.
  const places = regions.filter(({ level }) => level === "municipality").length;
  if (postalCodes.length < places) {
    throw new Error(
      `the street list has only ${postalCodes.length} postcodes for ${places} places`,
    );
  }
  // The register knows the postcode of the town hall, also where no street is recorded.
  const all = [
    ...postalCodes,
    ...regions.flatMap(({ postalCode, key }) =>
      postalCode ? [{ postalCode, regionKey: key }] : [],
    ),
  ];
  // Without those of closed places, which are meant to go.
  const { rowCount: before } = await client.query(
    `select 1 from market.region_postal_code c
     join market.region r on r.id = c.region_id where r.valid_to is null`,
  );
  await client.query("delete from market.region_postal_code");
  const { rowCount: after } = await client.query(
    `insert into market.region_postal_code (region_id, postal_code)
     select distinct r.id, new.postal_code
     from unnest($1::text[], $2::text[]) as new (postal_code, region_key)
     join market.region r on r.official_key = new.region_key
       and r.level = 'municipality' and r.valid_to is null`,
    [all.map((pair) => pair.postalCode), all.map((pair) => pair.regionKey)],
  );
  const [old, current] = [before ?? 0, after ?? 0];
  if (current < old * (1 - MAX_LOST_POSTCODES_SHARE)) {
    throw new Error(`only ${current} of ${old} postcodes would remain`);
  }
}
