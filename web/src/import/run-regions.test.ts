import { strFromU8 } from "fflate";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { startTestDatabase } from "../../test/postgres";
import { fixtureBytes, HTML, registerZip } from "../../test/regional-fixtures";
import { REGION_URLS, runRegions } from "./run-regions";

let db: Awaited<ReturnType<typeof startTestDatabase>>;
let answers: Record<string, () => Response>;

beforeAll(async () => {
  db = await startTestDatabase();
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.admin.query("truncate market.region_postal_code");
  await db.admin.query("delete from market.region where level <> 'country'");
  answers = {
    [REGION_URLS.register]: () => new Response(registerZip().slice()),
    [REGION_URLS.districts]: () =>
      new Response(fixtureBytes("regional/districts.xlsx").slice()),
    [REGION_URLS.streets]: () =>
      new Response(fixtureBytes("regional/streets.csv").slice()),
  };
});

const run = () =>
  runRegions({
    pool: db.admin,
    fetch: (input) => {
      const answer = answers[input as string];
      return answer
        ? Promise.resolve(answer())
        : Promise.reject(new Error(`unexpected address ${input as string}`));
    },
    retryDelayMs: 1,
  });

async function stored(): Promise<number> {
  const { rows } = await db.admin.query<{ n: number }>(
    "select count(*)::int as n from market.region where level <> 'country'",
  );
  return rows[0]?.n ?? 0;
}

test("loads all places and can be repeated", async () => {
  expect(await run()).toEqual({ added: 45, closed: 0 });
  expect(await run()).toEqual({ added: 0, closed: 0 });
  expect(await stored()).toBe(45);
});

test.each(Object.keys(REGION_URLS) as (keyof typeof REGION_URLS)[])(
  "changes nothing when %s cannot be used",
  async (key) => {
    answers[REGION_URLS[key]] = () => new Response(HTML.slice());
    await expect(run()).rejects.toThrow();
    expect(await stored()).toBe(0);
  },
);

test("does not run while an import is running", async () => {
  const other = await db.admin.connect();
  try {
    await other.query("select pg_advisory_lock(4716002)");
    await expect(run()).rejects.toThrow(/already running/);
  } finally {
    other.release(true);
  }
});

/** A street list that ends after a few lines, but is otherwise intact. */
const shortStreets = () => {
  const lines = strFromU8(fixtureBytes("regional/streets.csv")).split("\n");
  return new Response(lines.slice(0, 3).join("\n"));
};
const postcodes = async () => {
  const { rows } = await db.admin.query<{ n: number }>(
    "select count(*)::int as n from market.region_postal_code",
  );
  return rows[0]?.n;
};

test("a shortened street list does not replace the stored postcodes", async () => {
  await run();
  const before = await postcodes();
  answers[REGION_URLS.streets] = shortStreets;
  await expect(run()).rejects.toThrow(/postcodes/);
  expect(await postcodes()).toBe(before);
});

test("a shortened street list is rejected on the first load too", async () => {
  answers[REGION_URLS.streets] = shortStreets;
  await expect(run()).rejects.toThrow(/postcodes/);
  expect(await stored()).toBe(0);
});

test("a stored list that would lose many postcodes is kept", async () => {
  await run();
  await db.admin.query(
    `insert into market.region_postal_code (region_id, postal_code)
     select id, '99' || n from market.region, generate_series(100, 119) n
     where official_key = '01002000'`,
  );
  await expect(run()).rejects.toThrow(/postcodes/);
});
