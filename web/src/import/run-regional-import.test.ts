import { strFromU8, strToU8 } from "fflate";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { startTestDatabase } from "../../test/postgres";
import {
  editionZip,
  loadPlaces,
  regionalBody,
} from "../../test/regional-fixtures";
import { REGIONAL_CATALOGUE } from "@/sources/regional-catalogue";
import { runImport } from "./run-import";

let db: Awaited<ReturnType<typeof startTestDatabase>>;
let requested: string[];
let answers: [RegExp, () => Response][];
let now: string;

beforeAll(async () => {
  db = await startTestDatabase();
  await loadPlaces(db.admin);
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  requested = [];
  answers = [];
  now = "2026-12-27T12:00:00Z";
  vi.spyOn(console, "warn").mockImplementation(() => {});
  await db.admin.query(
    "truncate market.observation, market.series, market.import_run restart identity cascade",
  );
});

/** The rates of a district from the interface; every district answers with those of Munich. */
const currentRate = () =>
  new Response(regionalBody("Kreis=M%C3%BCnchen%2C").slice());
const isInterface = (url: string) => url.includes("EckwerteTabelleALOKr");

const run = (overrides: Partial<Parameters<typeof runImport>[0]> = {}) =>
  runImport({
    pool: db.admin,
    catalogue: [],
    fetch: (input) => {
      const url = input as string;
      requested.push(url);
      const answer = answers.find(([pattern]) => pattern.test(url))?.[1];
      if (answer) return Promise.resolve(answer());
      if (isInterface(url)) return Promise.resolve(currentRate());
      return Promise.resolve(new Response(regionalBody(url).slice()));
    },
    now: () => new Date(now),
    notifier: { sourceFailing: () => Promise.resolve() },
    retryDelayMs: 1,
    pauseMs: 0,
    ...overrides,
  });

const statuses = (results: Awaited<ReturnType<typeof runImport>>) =>
  Object.fromEntries(results.map((r) => [r.source, r.status]));

async function values(indicator: string, region: string) {
  const { rows } = await db.admin.query<{ period: string; value: string }>(
    `select o.period::text as period, o.value::text as value
     from market.latest_observation o
     join market.series s on s.id = o.series_id
     join market.indicator i on i.id = s.indicator_id
     join market.region r on r.id = s.region_id
     where i.key = $1 and r.official_key = $2 order by o.period`,
    [indicator, region],
  );
  return rows.map(({ period, value }) => [period, Number(value)] as const);
}

test("stores the figures of all levels, and nothing on a second run", async () => {
  const first = await run();
  expect(statuses(first)).toEqual({
    destatis: "succeeded",
    labour_agency: "succeeded",
    eurostat: "succeeded",
  });
  expect((await values("inhabitants", "09162000")).at(-1)).toEqual([
    "2024-01-01",
    1_505_005,
  ]);
  expect((await values("median_age", "01002")).at(-1)).toEqual([
    "2025-01-01",
    40.1,
  ]);
  expect((await values("gdp_per_capita", "01")).at(-1)).toEqual([
    "2024-01-01",
    43_100,
  ]);
  expect((await values("company_insolvencies", "DE")).at(-1)).toEqual([
    "2025-01-01",
    24_064,
  ]);
  expect((await values("unemployment_rate", "DE")).at(-1)).toEqual([
    "2026-11-01",
    6.2,
  ]);

  const failed = await db.admin.query(
    "select error from market.import_run where error is not null",
  );
  expect(failed.rows).toEqual([]);
  const second = await run();
  expect(second.map((r) => r.rowsWritten)).toEqual([0, 0, 0]);
});

test("a revised value adds one row", async () => {
  await run({ only: "destatis" });
  answers = [
    [
      /GV100AD31122024/,
      () =>
        new Response(
          editionZip(2024, (line) =>
            line.slice(10, 18) === "09162000"
              ? line.replace("00001505005", "00001505006")
              : line,
          ).slice(),
        ),
    ],
  ];
  now = "2026-12-28T12:00:00Z";
  // Munich as municipality and as district, Bavaria and Germany.
  expect((await run({ only: "destatis" }))[0]?.rowsWritten).toBe(4);
});

test("a district that the register does not know is left out", async () => {
  expect(statuses(await run({ only: "labour_agency" }))).toEqual({
    labour_agency: "succeeded",
  });
  expect(await values("unemployment_rate", "06415")).toEqual([]);
  expect(await values("unemployment_rate", "01002")).not.toEqual([]);
  expect(vi.mocked(console.warn).mock.calls.join()).toContain("06415");
});

test("too many unknown regions fail, and earlier values stay", async () => {
  await run({ only: "destatis" });
  const before = await values("inhabitants", "01002000");
  let i = 0;
  answers = [
    [
      /GV100AD3112(\d{4})/,
      () => {
        const year = 2017 + (i++ % 8);
        return new Response(
          editionZip(year, (line) =>
            line.replace(/^(60\d{8}12)066/, "$1999"),
          ).slice(),
        );
      },
    ],
  ];
  expect(statuses(await run({ only: "destatis" }))).toEqual({
    destatis: "partial",
  });
  expect(await values("inhabitants", "01002000")).toEqual(before);
});

test("a shortened history is rejected", async () => {
  await run({ only: "destatis" });
  answers = [
    [
      /52411-0160/,
      () =>
        new Response(
          strToU8(
            strFromU8(regionalBody("52411-0160"), true).replace(
              /^2010;/m,
              "x;",
            ),
            true,
          ).slice(),
        ),
    ],
  ];
  expect(statuses(await run({ only: "destatis" }))).toEqual({
    destatis: "partial",
  });
  const { rows } = await db.admin.query<{ error: string }>(
    "select error from market.import_run where status = 'partial'",
  );
  expect(rows[0]?.error).toMatch(/company_insolvencies.*2010-01-01/);
});

describe("the interface for current rates", () => {
  const calls = () => requested.filter(isInterface).length;
  const latest = async () =>
    (await values("unemployment_rate", "01002")).at(-1);

  test("adds the latest months, which the yearly file must not remove", async () => {
    await run({ only: "labour_agency" });
    expect(await latest()).toEqual(["2026-11-01", 5.4]);
    // The interface repeats November 2025. There the yearly file counts.
    expect(await values("unemployment_rate", "01002")).toContainEqual([
      "2025-11-01",
      7.9,
    ]);
    expect(calls()).toBe(14);
    expect(statuses(await run({ only: "labour_agency" }))).toEqual({
      labour_agency: "succeeded",
    });
    expect(await latest()).toEqual(["2026-11-01", 5.4]);
  });

  test("is not asked again in the same month", async () => {
    await run({ only: "labour_agency" });
    requested = [];
    await run({ only: "labour_agency" });
    expect(calls()).toBe(0);
  });

  test("is left alone when the next month is not published yet", async () => {
    await run({ only: "labour_agency" });
    requested = [];
    now = "2027-01-02T12:00:00Z";
    await run({ only: "labour_agency" });
    expect(calls()).toBe(3);
  });

  test("one failing district does not stop the others", async () => {
    answers = [[/Kreis=Kiel/, () => new Response("", { status: 404 })]];
    expect(statuses(await run({ only: "labour_agency" }))).toEqual({
      labour_agency: "succeeded",
    });
    expect((await latest())?.[0]).toBe("2025-12-01");
    expect((await values("unemployment_rate", "09162")).at(-1)?.[0]).toBe(
      "2026-11-01",
    );
  });

  test("a failing interface is an error and keeps the yearly values", async () => {
    answers = [[/Kreis=/, () => new Response("", { status: 404 })]];
    expect(
      statuses(await run({ only: "labour_agency", maxFailuresInARow: 5 })),
    ).toEqual({ labour_agency: "partial" });
    expect(calls()).toBe(5);
    expect((await latest())?.[0]).toBe("2025-12-01");
  });
});

test("a source that is down does not affect the others", async () => {
  answers = [[/arbeitsagentur/, () => new Response("", { status: 500 })]];
  expect(statuses(await run())).toEqual({
    destatis: "succeeded",
    labour_agency: "failed",
    eurostat: "succeeded",
  });
});

test("without places the message says what to do", async () => {
  const empty = await startTestDatabase();
  try {
    await run({ pool: empty.admin, only: "destatis" });
    const { rows } = await empty.admin.query<{ error: string }>(
      "select error from market.import_run where status <> 'succeeded'",
    );
    expect(rows[0]?.error).toMatch(/market:regions/);
  } finally {
    await empty.stop();
  }
}, 180_000);

test("an edition without a whole state is rejected", async () => {
  await run({ only: "destatis" });
  const before = await values("inhabitants", "DE");
  answers = [
    [
      /GV100AD31122024/,
      () =>
        new Response(
          editionZip(2024, (line) =>
            line.slice(10, 12) === "09" ? "" : line,
          ).slice(),
        ),
    ],
  ];
  now = "2026-12-28T12:00:00Z";
  const [result] = await run({ only: "destatis" });
  expect(result?.status).not.toBe("succeeded");
  expect(await values("inhabitants", "DE")).toEqual(before);
});

test("a delivery without a state that is already stored is rejected", async () => {
  await run({ only: "destatis" });
  const definition = REGIONAL_CATALOGUE.find(
    ({ id }) => id === "company_insolvencies",
  );
  if (!definition) throw new Error("no definition");
  const [result] = await run({
    only: "destatis",
    regional: [
      {
        ...definition,
        parse: (bodies) =>
          definition.parse(bodies).filter(({ region }) => region !== "01"),
      },
    ],
  });
  expect(result?.status).toBe("failed");
  const { rows } = await db.admin.query<{ error: string }>(
    "select error from market.import_run where error is not null",
  );
  expect(rows[0]?.error).toMatch(/01/);
});
