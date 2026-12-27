import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";
import type { PoolClient } from "pg";
import type { Point } from "@/domain/types";
import { MIGRATIONS, startTestDatabase } from "../../test/postgres";
import { migrate } from "./migrate";
import { ensureSeries, readLatest, writePoints } from "./series-store";

let db: Awaited<ReturnType<typeof startTestDatabase>>;
let client: PoolClient;
let runId: string;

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
    "truncate market.observation, market.series, market.import_run restart identity cascade",
  );
  const run = await client.query<{ id: string }>(
    `insert into market.import_run (source_id, started_at, status)
     select id, now(), 'running' from market.source where key = 'bundesbank' returning id`,
  );
  runId = run.rows[0]?.id ?? "";
});

const RATE = {
  indicator: "mortgage_rate",
  regionKey: "DE",
  source: "bundesbank",
  frequency: "month",
  externalKey: "BBIM1.X",
} as const;
const JAN: Point = { period: "2026-01-01", value: 3.95, provisional: false };
const FEB: Point = { period: "2026-02-01", value: 4.26, provisional: true };
const FIRST = new Date("2026-03-01T06:00:00Z");
const SECOND = new Date("2026-03-02T06:00:00Z");

const rowCount = async () => {
  const result = await client.query<{ count: string }>(
    "select count(*) from market.observation",
  );
  return Number(result.rows[0]?.count);
};

test("a second migration run applies nothing", async () => {
  expect(await migrate(db.admin, MIGRATIONS)).toEqual([]);
  const versions = await db.admin.query<{ version: string }>(
    "select version from public.schema_version",
  );
  expect(versions.rows.map((row) => row.version)).toContain("001");
});

describe("ensureSeries", () => {
  test("returns the same series for the same key", async () => {
    const id = await ensureSeries(client, RATE);
    expect(await ensureSeries(client, RATE)).toBe(id);
    expect(await ensureSeries(client, { ...RATE, variant: "house" })).not.toBe(
      id,
    );
  });

  test("marks series with a formula as derived", async () => {
    const id = await ensureSeries(client, {
      indicator: "affordability_index",
      regionKey: "DE",
      source: "groundy",
      frequency: "quarter",
      formulaVersion: 1,
    });
    const { rows } = await client.query(
      "select kind, formula_version from market.series where id = $1",
      [id],
    );
    expect(rows).toEqual([{ kind: "derived", formula_version: 1 }]);
  });

  test("rejects an unknown region", async () => {
    await expect(
      ensureSeries(client, { ...RATE, regionKey: "XX" }),
    ).rejects.toThrow(/XX/);
  });
});

describe("writePoints", () => {
  test("stores points and reads them back as numbers and plain dates", async () => {
    const id = await ensureSeries(client, RATE);
    expect(await writePoints(client, id, [JAN, FEB], runId, FIRST)).toBe(2);
    expect(await readLatest(client, id)).toEqual([JAN, FEB]);
  });

  test("writes nothing when the data is unchanged", async () => {
    const id = await ensureSeries(client, RATE);
    const thirds = [{ ...JAN, value: 10 / 3 }, FEB];
    await writePoints(client, id, thirds, runId, FIRST);
    expect(await writePoints(client, id, thirds, runId, SECOND)).toBe(0);
    expect(await rowCount()).toBe(2);
  });

  test("keeps both the old and the revised value", async () => {
    const id = await ensureSeries(client, RATE);
    await writePoints(client, id, [JAN, FEB], runId, FIRST);
    const revised = { ...JAN, value: 3.96 };
    expect(await writePoints(client, id, [revised, FEB], runId, SECOND)).toBe(
      1,
    );
    expect(await readLatest(client, id)).toEqual([revised, FEB]);
    const { rows } = await client.query<{ value: string }>(
      "select value from market.observation where period = '2026-01-01' order by recorded_at",
    );
    expect(rows.map((row) => Number(row.value))).toEqual([3.95, 3.96]);
  });

  test("records the change from provisional to final", async () => {
    const id = await ensureSeries(client, RATE);
    await writePoints(client, id, [FEB], runId, FIRST);
    const final = { ...FEB, provisional: false };
    expect(await writePoints(client, id, [final], runId, SECOND)).toBe(1);
    expect(await readLatest(client, id)).toEqual([final]);
  });

  test("accepts an empty list", async () => {
    const id = await ensureSeries(client, RATE);
    expect(await writePoints(client, id, [], runId, FIRST)).toBe(0);
  });
});

test("the web role can read but not write", async () => {
  const id = await ensureSeries(client, RATE);
  await writePoints(client, id, [JAN], runId, FIRST);
  const { rows } = await db.reader.query(
    "select series_id from market.latest_observation",
  );
  expect(rows).toHaveLength(1);
  await expect(
    db.reader.query(
      "insert into market.region (official_key, level, name, valid_from) values ('X', 'state', 'X', '2000-01-01')",
    ),
  ).rejects.toMatchObject({ code: "42501" });
  await expect(
    db.reader.query("delete from market.observation"),
  ).rejects.toMatchObject({ code: "42501" });
});
