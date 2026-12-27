import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";
import { CATALOGUE } from "@/sources/catalogue";
import { startTestDatabase } from "../../test/postgres";
import { fixtureBody } from "../../test/source-fixtures";
import { runImport } from "./run-import";

type Answer = () => Response | Promise<Response>;

let db: Awaited<ReturnType<typeof startTestDatabase>>;
/** Answers that replace the recorded one, by indicator. */
let answers: Map<string, Answer>;
let requested: string[];
let alerts: [string, number, string][];

beforeAll(async () => {
  db = await startTestDatabase();
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  answers = new Map();
  requested = [];
  alerts = [];
  await db.admin.query(
    "truncate market.observation, market.series, market.import_run restart identity cascade",
  );
});

const urlOf = (indicator: string) =>
  CATALOGUE.find((d) => d.indicator === indicator)?.url ?? "";
const indicatorOf = (url: string) =>
  CATALOGUE.find((d) => d.url === url)?.indicator ?? url;
const recorded = (indicator: string) => fixtureBody(urlOf(indicator));
const replace = (indicator: string, body: string) =>
  answers.set(indicator, () => new Response(body));
const status = (code: number) => () =>
  new Response("problem", { status: code });

const run = (overrides: Partial<Parameters<typeof runImport>[0]> = {}) =>
  runImport({
    pool: db.admin,
    fetch: async (input) => {
      const indicator = indicatorOf(input as string);
      requested.push(indicator);
      const answer = answers.get(indicator);
      return answer ? answer() : new Response(recorded(indicator));
    },
    now: () => new Date("2026-12-27T12:00:00Z"),
    notifier: {
      sourceFailing(source, failures, error) {
        alerts.push([source, failures, error]);
        return Promise.resolve();
      },
    },
    retryDelayMs: 1,
    regional: [],
    ...overrides,
  });

const statuses = (result: Awaited<ReturnType<typeof runImport>>) =>
  Object.fromEntries(result.map((entry) => [entry.source, entry.status]));

async function stored(indicator: string): Promise<[string, number][]> {
  const { rows } = await db.admin.query<{ period: string; value: string }>(
    `select o.period::text as period, o.value::text as value
     from market.latest_observation o
     join market.series s on s.id = o.series_id
     join market.indicator i on i.id = s.indicator_id
     where i.key = $1 order by o.period`,
    [indicator],
  );
  return rows.map((row) => [row.period, Number(row.value)]);
}

async function rowCount(): Promise<number> {
  const { rows } = await db.admin.query<{ count: string }>(
    "select count(*) from market.observation",
  );
  return Number(rows[0]?.count);
}

const OK = { ecb: "succeeded", bundesbank: "succeeded", eurostat: "succeeded" };

describe("a complete run", () => {
  test("stores every series and the calculated ones", async () => {
    expect(statuses(await run())).toEqual(OK);
    expect((await stored("mortgage_rate")).at(-1)).toEqual([
      "2026-10-01",
      4.26,
    ]);
    const index = await stored("affordability_index");
    expect(index).toHaveLength(86);
    expect(index.at(-1)?.[1]).toBeCloseTo(106.87, 1);
    expect((await stored("inflation")).at(-1)?.[0]).toBe("2026-11-01");
  });

  test("repeated with the same data writes nothing", async () => {
    await run();
    const before = await rowCount();
    const second = await run();
    expect(second.map((entry) => entry.rowsWritten)).toEqual([0, 0, 0]);
    expect(await rowCount()).toBe(before);
  });

  test("can be limited to one source", async () => {
    expect(statuses(await run({ only: "ecb" }))).toEqual({ ecb: "succeeded" });
    expect(requested).toEqual(["deposit_rate"]);
  });
});

describe("a failing source", () => {
  test("does not affect the others", async () => {
    for (const definition of CATALOGUE) {
      if (definition.source === "eurostat") {
        answers.set(definition.indicator, status(500));
      }
    }
    expect(statuses(await run())).toEqual({ ...OK, eurostat: "failed" });
    expect(await stored("mortgage_rate")).toHaveLength(286);
    expect(await stored("affordability_index")).toEqual([]);
  });

  test("is partial when only one of its series fails", async () => {
    answers.set("cpi", status(404));
    expect(statuses(await run())).toEqual({ ...OK, bundesbank: "partial" });
    expect(await stored("cpi")).toEqual([]);
    expect(await stored("affordability_index")).toHaveLength(86);
  });

  test("raises an alert on the third failure in a row only", async () => {
    answers.set("deposit_rate", status(404));
    await run({ only: "ecb" });
    await run({ only: "ecb" });
    expect(alerts).toEqual([]);
    await run({ only: "ecb" });
    expect(alerts).toEqual([["ecb", 3, expect.stringContaining("404")]]);
    await run({ only: "ecb" });
    expect(alerts).toHaveLength(1);
  });

  test("starts counting again after a success", async () => {
    const fail = () => answers.set("deposit_rate", status(404));
    fail();
    await run({ only: "ecb" });
    await run({ only: "ecb" });
    answers.clear();
    await run({ only: "ecb" });
    fail();
    await run({ only: "ecb" });
    expect(alerts).toEqual([]);
  });
});

describe("a suspicious answer is rejected and the old values stay", () => {
  test.each([
    [
      "a shortened history",
      () => recorded("mortgage_rate").replace(/^2003-01;.*\n/m, ""),
      /2003-01/,
    ],
    [
      "an implausible value",
      () => recorded("mortgage_rate").replace("2026-10;4,26", "2026-10;400"),
      /400/,
    ],
    [
      "a period in the future",
      () => `${recorded("mortgage_rate")}\n2027-01;4,30;\n`,
      /2027-01/,
    ],
    ["an error page", () => "<html>maintenance</html>", /no values/],
  ])("%s", async (_, body, message) => {
    await run();
    const before = await stored("mortgage_rate");
    replace("mortgage_rate", body());
    expect(statuses(await run())).toEqual({ ...OK, bundesbank: "partial" });
    expect(await stored("mortgage_rate")).toEqual(before);
    const { rows } = await db.admin.query<{ error: string }>(
      "select error from market.import_run where status = 'partial'",
    );
    expect(rows[0]?.error).toMatch(message);
  });
});

describe("retries", () => {
  const sequence = (...steps: Answer[]): Answer => {
    let call = 0;
    return () => {
      const step = steps[Math.min(call++, steps.length - 1)];
      if (!step) throw new Error("no answer defined");
      return step();
    };
  };
  const good: Answer = () => new Response(recorded("deposit_rate"));

  test.each<[string, Answer]>([
    ["503", status(503)],
    ["429", status(429)],
    ["a network error", () => Promise.reject(new TypeError("fetch failed"))],
  ])("recovers from %s", async (_, problem) => {
    answers.set("deposit_rate", sequence(problem, good));
    expect(statuses(await run({ only: "ecb" }))).toEqual({ ecb: "succeeded" });
    expect(requested).toHaveLength(2);
  });

  test("gives up after three attempts", async () => {
    answers.set("deposit_rate", status(503));
    expect(statuses(await run({ only: "ecb" }))).toEqual({ ecb: "failed" });
    expect(requested).toHaveLength(3);
  });

  test("does not repeat a request the server refused", async () => {
    answers.set("deposit_rate", status(404));
    await run({ only: "ecb" });
    expect(requested).toHaveLength(1);
  });
});

test("refuses to run twice at the same time", async () => {
  let release = () => {};
  const blocked = new Promise<void>((resolve) => (release = resolve));
  let started = () => {};
  const running = new Promise<void>((resolve) => (started = resolve));
  answers.set("deposit_rate", async () => {
    started();
    await blocked;
    return new Response(recorded("deposit_rate"));
  });
  const first = run({ only: "ecb" });
  await running;
  await expect(run({ only: "ecb" })).rejects.toThrow(/already running/);
  release();
  expect(statuses(await first)).toEqual({ ecb: "succeeded" });
});

test("a run that was killed counts as failed", async () => {
  await db.admin.query(
    `insert into market.import_run (source_id, started_at, status)
     select id, now(), 'running' from market.source where key = 'ecb'`,
  );
  await run({ only: "ecb" });
  const { rows } = await db.admin.query(
    "select status, finished_at is not null as finished from market.import_run order by id limit 1",
  );
  expect(rows).toEqual([{ status: "failed", finished: true }]);
});
