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
import { loadPlaces } from "../../test/regional-fixtures";
import { fixtureBody } from "../../test/source-fixtures";
import { recordedRegional } from "./recorded-regional";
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

const importRegional = (now: string) =>
  runImport({
    pool: db.admin,
    catalogue: [],
    fetch: (url) => {
      const body = recordedRegional(url as string);
      return Promise.resolve(
        body ? new Response(body.slice()) : new Response("", { status: 404 }),
      );
    },
    now: () => new Date(now),
    notifier: { sourceFailing: () => Promise.resolve() },
    pauseMs: 0,
  });

beforeAll(async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  db = await startTestDatabase();
  await loadPlaces(db.admin);
  await importAt(RECORDED_AT);
  await importRegional(RECORDED_AT);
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

  test("returns the figures of a district with the source of that level", async () => {
    const reader = create(at("2026-12-27"));
    const age = await reader.getSeries("median_age", "01002");
    expect(age).toMatchObject({
      region: { name: "Kiel, Landeshauptstadt", level: "district" },
      unit: "years",
      source: { attribution: "Quelle: Eurostat, Datensatz demo_r_pjanind3" },
    });
    expect(age?.points.at(-1)?.value).toBe(40.1);
    const state = await reader.getSeries("median_age", "01");
    expect(state?.source.attribution).toMatch(/demo_r_pjanind2/);
    const rate = await reader.getSeries("unemployment_rate", "09162");
    expect(rate?.points.at(-1)).toMatchObject({
      period: "2026-11-01",
      value: 5.4,
    });
  });

  test("has no value for a level that the source does not cover", async () => {
    const reader = create(at("2026-12-27"));
    expect(await reader.getSeries("unemployment_rate", "01002000")).toBeNull();
    expect(await reader.getSeries("company_insolvencies", "01002")).toBeNull();
  });

  test("does not classify inhabitants, because the census changed the basis", async () => {
    const view = await create(at("2026-12-27")).getSeries(
      "inhabitants",
      "09162000",
    );
    expect(view?.points.at(-1)?.value).toBe(1_505_005);
    expect(view?.classification).toBeNull();
  });

  test("getPlace returns a municipality with everything above it", async () => {
    const reader = create(at("2026-12-27"));
    expect(await reader.getPlace("01002000")).toEqual({
      municipality: {
        key: "01002000",
        name: "Kiel, Landeshauptstadt",
        level: "municipality",
      },
      district: {
        key: "01002",
        name: "Kiel, Landeshauptstadt",
        level: "district",
      },
      state: { key: "01", name: "Schleswig-Holstein", level: "state" },
      country: { key: "DE", name: "Deutschland", level: "country" },
    });
    expect(await reader.getPlace("99999999")).toBeNull();
    expect(await reader.getPlace("01002")).toBeNull();
  });

  describe("searchPlaces", () => {
    const search = (query: string) =>
      create(at("2026-12-27")).searchPlaces(query);
    const names = async (query: string) =>
      (await search(query)).hits.map((hit) => hit.name);

    test.each(["münchen", "Muenchen", "80331", " MÜNCHEN,  landes"])(
      "finds Munich for %j",
      async (query) => {
        expect(await names(query)).toEqual(["München, Landeshauptstadt"]);
      },
    );

    test("understands a postcode together with a name", async () => {
      expect(await names("80331 München")).toEqual([
        "München, Landeshauptstadt",
      ]);
      expect(await names("D-24103 Kiel")).toEqual(["Kiel, Landeshauptstadt"]);
      expect(await names("01945 Ruhland")).toEqual(["Ruhland, Stadt"]);
      // The name of a quarter or a misspelt one must not hide the postcode.
      expect(await names("01945 Altstadt")).toHaveLength(11);
    });

    test("returns every municipality of a shared postcode", async () => {
      expect(await names("01945")).toHaveLength(11);
    });

    test("tells places of the same name apart", async () => {
      const { hits, more } = await search("Neuenkirchen");
      expect(hits).toHaveLength(11);
      expect(more).toBe(false);
      expect(new Set(hits.map((hit) => hit.key)).size).toBe(11);
      for (const hit of hits) {
        expect(hit.district).not.toBe("");
        expect(hit.state).not.toBe("");
      }
    });

    test("finds the places of a state, largest first, at most 20", async () => {
      expect((await names("Bayern"))[0]).toBe("München, Landeshauptstadt");
      expect((await names("Brandenburg")).length).toBe(11);
    });

    test("matches the start of words only", async () => {
      expect(await names("kirchen")).toEqual([]);
    });

    test.each(["", "%", "_", "k", "99999", "Xyzstadt", "ab".repeat(5000)])(
      "has no hits for unusable input",
      async (query) => {
        expect(await search(query)).toEqual({ hits: [], more: false });
      },
    );
  });
});

test("search returns 20 hits and says that there are more", async () => {
  await db.admin.query(
    `insert into market.region (official_key, level, name, search_name, inhabitants, parent_id, valid_from)
     select '09184' || n, 'municipality', 'Testort ' || n, 'testort ' || n, n,
       (select id from market.region where official_key = '09184'), '2025-12-31'
     from generate_series(900, 920) n`,
  );
  const found = await new PostgresReader(db.reader).searchPlaces("Testort");
  expect(found.hits).toHaveLength(20);
  expect(found.hits[0]?.name).toBe("Testort 920");
  expect(found.more).toBe(true);
});

const REGIONAL: [IndicatorKey, string][] = [
  ["inhabitants", "09162000"],
  ["inhabitants", "01"],
  ["unemployment_rate", "01002"],
  ["unemployment_rate", "DE"],
  ["median_age", "09"],
  ["gdp_per_capita", "09162"],
  ["company_insolvencies", "DE"],
];
test.each(REGIONAL)("both readers agree on %s of %s", async (...key) => {
  const now = at("2026-12-27");
  const stored = await new PostgresReader(db.reader, now).getSeries(...key);
  expect(stored).not.toBeNull();
  expect(stored).toEqual(await new FixtureReader(now).getSeries(...key));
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
