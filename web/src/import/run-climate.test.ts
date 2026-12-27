import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  test,
  vi,
} from "vitest";
import { readClimate } from "@/db/climate-store";
import { gridUrl } from "@/sources/dwd-grid";
import { windUrl } from "@/sources/dwd-wind";
import {
  fill,
  precipitationGzip,
  SMALL,
  sunZip,
  windFile,
} from "../../test/climate-fixtures";
import { startTestDatabase } from "../../test/postgres";
import { runClimate } from "./run-climate";

const MUNICH = { lat: 48.1402, lon: 11.56 };

let db: Awaited<ReturnType<typeof startTestDatabase>>;
let folder: string;
const winds = new Map<number, Uint8Array<ArrayBuffer>>();
/** Answers that replace the usual one, by address. */
let answers: Map<string, () => Response>;
let requested: string[];

beforeAll(async () => {
  db = await startTestDatabase();
  for (const days of [28, 29, 30, 31]) {
    winds.set(days, await windFile(days * 24, () => 30));
  }
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.admin.query("truncate market.climate_grid cascade");
  answers = new Map();
  requested = [];
  folder = mkdtempSync(join(tmpdir(), "climate-test-"));
  vi.stubEnv("TMPDIR", folder);
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(folder, { recursive: true });
});

function answer(url: string): Response {
  const own = answers.get(url);
  if (own) return own();
  if (url.includes("radiation"))
    return new Response(sunZip(fill(1100)).slice());
  if (url.includes("precipitation")) {
    return new Response(precipitationGzip(fill(800)).slice());
  }
  const days = Number(/(\d\d)23\.nc$/.exec(url)?.[1]);
  return new Response(winds.get(days));
}

const run = (today = "2026-12-27") =>
  runClimate({
    pool: db.admin,
    fetch: (input) => {
      requested.push(input as string);
      return Promise.resolve(answer(input as string));
    },
    now: () => new Date(`${today}T12:00:00Z`),
    retryDelayMs: 1,
    limits: SMALL,
  });
const missing = () => new Response("", { status: 404 });
const climate = () => readClimate(db.reader, MUNICH);

test("loads ten years once and then only the new one", async () => {
  expect(await run()).toMatchObject({ from: 2016, to: 2025 });
  expect(requested).toHaveLength(10 * 14);
  expect(await climate()).toEqual({
    sun: { value: 1100, average: 1100, from: 2016, to: 2025 },
    precipitation: { value: 800, average: 800, from: 2016, to: 2025 },
    wind: { value: 3, average: 3, from: 2016, to: 2025 },
  });

  requested = [];
  expect(await run()).toEqual({ from: 2016, to: 2025, loaded: [] });
  expect(requested).toEqual([]);

  expect(await run("2028-01-30")).toMatchObject({ from: 2018, to: 2027 });
  expect(requested).toHaveLength(2 * 14);
  expect(readdirSync(folder)).toEqual([]);
});

test.each([
  ["sun", gridUrl("sun", 2025)],
  ["wind in December", windUrl(2025, 12)],
])(
  "takes the ten years before while %s of the last year is missing",
  async (_, url) => {
    answers.set(url, missing);
    expect(await run("2026-01-10")).toMatchObject({ from: 2015, to: 2024 });
    expect((await climate()).wind).toMatchObject({ from: 2015, to: 2024 });
  },
);

test("a file that is missing in an older year is an error", async () => {
  answers.set(windUrl(2019, 3), missing);
  await expect(run()).rejects.toThrow(/wind 2019/);
});

test("a failing month keeps what is there, and the next run goes on", async () => {
  await run("2025-12-27");
  answers.set(windUrl(2025, 7), () => new Response("", { status: 503 }));
  await expect(run()).rejects.toThrow(/wind 2025.*503/);
  expect((await climate()).sun).toMatchObject({ from: 2015, to: 2024 });
  expect(readdirSync(folder)).toEqual([]);

  answers.clear();
  requested = [];
  await run();
  expect(requested).toHaveLength(12); // sun and precipitation were kept
  expect((await climate()).sun).toMatchObject({ from: 2016, to: 2025 });
});
