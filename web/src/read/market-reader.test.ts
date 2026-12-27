import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { PostgresReader } from "@/db/postgres-reader";
import { runImport } from "@/import/run-import";
import { CATALOGUE, DERIVED, type IndicatorKey } from "@/sources/catalogue";
import { startTestDatabase } from "../../test/postgres";
import { fixtureBody } from "../../test/source-fixtures";
import { FixtureReader, RECORDED_AT } from "./fixture-reader";
import { getMarketReader } from "./index";
import type { MarketReader } from "./market-reader";

let db: Awaited<ReturnType<typeof startTestDatabase>>;
const importAt = (now: string, broken?: string) =>
  runImport({
    pool: db.admin,
    regional: [],
    fetch: (url) =>
      Promise.resolve(
        url === CATALOGUE.find((d) => d.indicator === broken)?.url
          ? new Response("gone", { status: 404 })
          : new Response(fixtureBody(url as string)),
      ),
    now: () => new Date(now),
    notifier: { sourceFailing: () => Promise.resolve() },
  });

beforeAll(async () => {
  db = await startTestDatabase();
  await importAt(RECORDED_AT);
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const at = (day: string) => () => new Date(`${day}T12:00:00Z`);
const ALL: IndicatorKey[] = [...CATALOGUE, ...DERIVED].map((d) => d.indicator);

describe.each<[string, (now: () => Date) => MarketReader]>([
  ["PostgresReader", (now) => new PostgresReader(db.reader, now)],
  ["FixtureReader", (now) => new FixtureReader(now)],
])("%s", (_, create) => {
  test("returns a series with everything needed to show it", async () => {
    const view = await create(at("2026-12-27")).getSeries(
      "mortgage_rate",
      "DE",
    );
    expect(view).toMatchObject({
      indicator: "mortgage_rate",
      region: { key: "DE", name: "Deutschland", level: "country" },
      frequency: "month",
      unit: "percent",
      decimals: 2,
      source: {
        name: "Deutsche Bundesbank",
        attribution: "Quelle: Deutsche Bundesbank",
      },
      retrievedAt: RECORDED_AT,
      stale: false,
    });
    expect(view?.points).toHaveLength(286);
    expect(view?.points.at(-1)).toEqual({
      period: "2026-10-01",
      value: 4.26,
      provisional: true,
    });
    // 4.26 is higher than all 119 other values of the last ten years.
    expect(view?.classification).toEqual({ shareLower: 1, trend: "up" });
  });

  test("marks a series as stale once its latest value is too old", async () => {
    const view = await create(at("2027-06-01")).getSeries(
      "mortgage_rate",
      "DE",
    );
    expect(view?.stale).toBe(true);
  });

  test("returns null for an unknown region", async () => {
    const reader = create(at("2026-12-27"));
    expect(await reader.getSeries("mortgage_rate", "XX")).toBeNull();
  });

  test("names the inputs of a calculated series", async () => {
    const reader = create(at("2026-12-27"));
    const index = await reader.getSeries("affordability_index", "DE");
    expect(index?.points).toHaveLength(86);
    expect(index?.source.attribution).toMatch(
      /^Eigene Berechnung.*Eurostat.*Bundesbank/,
    );
    const inflation = await reader.getSeries("inflation", "DE");
    expect(inflation?.source.attribution).toMatch(
      /^Eigene Berechnung.*Statistisches Bundesamt/,
    );
  });
});

test.each(ALL)("both readers agree on %s", async (indicator) => {
  const now = at("2026-12-27");
  const stored = await new PostgresReader(db.reader, now).getSeries(
    indicator,
    "DE",
  );
  expect(stored).not.toBeNull();
  expect(stored).toEqual(
    await new FixtureReader(now).getSeries(indicator, "DE"),
  );
});

test("a calculated series is as old as its oldest input", async () => {
  const reader = new PostgresReader(db.reader, at("2026-12-28"));
  const retrieved = async (indicator: IndicatorKey) =>
    (await reader.getSeries(indicator, "DE"))?.retrievedAt;

  const later = "2026-12-28T06:00:00.000Z";
  await importAt(later, "house_price_index");
  expect(await retrieved("mortgage_rate")).toBe(later);
  expect(await retrieved("inflation")).toBe(later);
  expect(await retrieved("house_price_index")).toBe(RECORDED_AT);
  expect(await retrieved("affordability_index")).toBe(RECORDED_AT);
});

describe("getMarketReader", () => {
  test("uses recorded data only when asked to", () => {
    vi.stubEnv("DATABASE_READ_URL", "");
    vi.stubEnv("MARKET_DATA", "fixture");
    expect(getMarketReader()).toBeInstanceOf(FixtureReader);
    vi.stubEnv("MARKET_DATA", "");
    expect(() => getMarketReader()).toThrow(/DATABASE_READ_URL/);
  });

  test("never shows recorded data where a database is configured", () => {
    vi.stubEnv("DATABASE_READ_URL", "postgres://localhost/groundy");
    vi.stubEnv("MARKET_DATA", "fixture");
    expect(() => getMarketReader()).toThrow(/DATABASE_READ_URL/);
    vi.stubEnv("MARKET_DATA", "");
    expect(getMarketReader()).toBeInstanceOf(PostgresReader);
  });
});
