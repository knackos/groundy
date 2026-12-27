import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createRequester, remember } from "./request";

const URL_WITH_ADDRESS = "https://example.org/?q=Leopoldstr&lat=48.1";
const DAY = 24 * 60 * 60 * 1000;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-27T12:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

type Answer = Response | Error | "hangs";

/** Gives the answers one after the other, the last one again and again. */
function setup(answers: Answer[], options = {}) {
  let index = 0;
  const fetch = vi.fn<typeof globalThis.fetch>((_, init) => {
    const answer = answers[Math.min(index++, answers.length - 1)];
    if (answer === "hangs") {
      return new Promise((_, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new Error("aborted"));
        });
      });
    }
    return answer instanceof Response
      ? Promise.resolve(answer.clone())
      : Promise.reject(answer ?? new Error("no answer planned"));
  });
  const request = createRequester({
    source: "photon",
    fetch,
    timeoutMs: 5000,
    perSecond: 1,
    perDay: 100,
    maxWaiting: 5,
    maxBytes: 1000,
    ...options,
  });
  return { fetch, request };
}
const status = (code: number) =>
  new Response(`${URL_WITH_ADDRESS} is wrong`, { status: code });
const ok = () => new Response("fine");

/** Runs all timers and gives the text or the message of the error. */
async function outcome(promise: Promise<string>): Promise<string> {
  const settled = promise.catch((error: unknown) =>
    error instanceof Error ? `failed: ${error.message}` : "failed",
  );
  await vi.runAllTimersAsync();
  return settled;
}

test("asks once if all is well, with a neutral name", async () => {
  const { fetch, request } = setup([ok()]);
  expect(
    await outcome(request(URL_WITH_ADDRESS, { method: "POST", body: "x" })),
  ).toBe("fine");
  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, init] = fetch.mock.calls[0] ?? [];
  expect(url).toBe(URL_WITH_ADDRESS);
  expect(init).toMatchObject({ method: "POST", body: "x" });
  expect(new Headers(init?.headers).get("user-agent")).toBe(
    "location-lookup/1.0",
  );
});

test.each([
  ["status 504", status(504)],
  ["status 429", status(429)],
  ["no connection", new Error(`cannot reach ${URL_WITH_ADDRESS}`)],
])("tries again after %s", async (_, first) => {
  const { fetch, request } = setup([first, ok()]);
  expect(await outcome(request(URL_WITH_ADDRESS))).toBe("fine");
  expect(fetch).toHaveBeenCalledTimes(2);
});

test.each([
  ["status 504 twice", status(504), 2, "photon: HTTP status 504"],
  ["status 400 at once", status(400), 1, "photon: HTTP status 400"],
  [
    "no connection",
    new Error(`cannot reach ${URL_WITH_ADDRESS}`),
    2,
    "photon: no answer",
  ],
  ["no answer in time", "hangs" as const, 2, "photon: no answer in time"],
  [
    "an answer that is too large",
    new Response("Leopoldstr".repeat(200)),
    1,
    "photon: the answer is too large",
  ],
])("fails with %s", async (_, answer, calls, message) => {
  const { fetch, request } = setup([answer]);
  expect(await outcome(request(URL_WITH_ADDRESS))).toBe(`failed: ${message}`);
  expect(fetch).toHaveBeenCalledTimes(calls);
});

test("gives up after the time limit of each attempt", async () => {
  const { fetch, request } = setup(["hangs"]);
  const result = request(URL_WITH_ADDRESS).catch(() => "failed");
  await vi.advanceTimersByTimeAsync(4999);
  expect(fetch.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(fetch.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(5500);
  expect(await result).toBe("failed");
});

test("keeps to the requests per second and turns away a crowd", async () => {
  const { fetch, request } = setup([ok()]);
  const all = Array.from({ length: 7 }, () => outcome(request("/")));
  await vi.advanceTimersByTimeAsync(0);
  // One runs, five wait, the seventh is turned away.
  expect(await all[6]).toBe("failed: photon: too many requests waiting");
  await vi.runAllTimersAsync();
  expect(
    (await Promise.all(all)).filter((text) => text === "fine"),
  ).toHaveLength(6);
  expect(fetch).toHaveBeenCalledTimes(6);
});

test("leaves a second between two requests", async () => {
  const { fetch, request } = setup([ok()]);
  const both = [request("/"), request("/")];
  await vi.advanceTimersByTimeAsync(999);
  expect(fetch).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(fetch).toHaveBeenCalledTimes(2);
  await Promise.all(both);
});

test("keeps to the requests per day, also when trying again", async () => {
  const { fetch, request } = setup([status(504), ok()], { perDay: 3 });
  expect(await outcome(request("/"))).toBe("fine");
  expect(await outcome(request("/"))).toBe("fine");
  expect(await outcome(request("/"))).toBe(
    "failed: photon: daily limit reached",
  );
  expect(fetch).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(DAY);
  expect(await outcome(request("/"))).toBe("fine");
});

test("remembers a result for a while", async () => {
  const load = vi.fn(() => Promise.resolve("value"));
  const memory = remember<string>({ ttlMs: 1000, max: 200 });
  expect(await memory("a", load)).toBe("value");
  await vi.advanceTimersByTimeAsync(999);
  await memory("a", load);
  expect(load).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  await memory("a", load);
  expect(load).toHaveBeenCalledTimes(2);
});

test("simultaneous requests share one answer, also a failure", async () => {
  const load = vi.fn(() => Promise.reject<string>(new Error("down")));
  const memory = remember<string>({ ttlMs: 1000, max: 200 });
  const both = await Promise.allSettled([memory("a", load), memory("a", load)]);
  expect(both.map(({ status }) => status)).toEqual(["rejected", "rejected"]);
  expect(load).toHaveBeenCalledTimes(1);
});

test("does not remember a failure", async () => {
  const load = vi
    .fn<() => Promise<string>>()
    .mockRejectedValueOnce(new Error("down"))
    .mockResolvedValueOnce("value");
  const memory = remember<string>({ ttlMs: 1000, max: 200 });
  await expect(memory("a", load)).rejects.toThrow("down");
  expect(await memory("a", load)).toBe("value");
});

test("forgets the oldest result when full", async () => {
  const load = vi.fn((key: string) => Promise.resolve(key));
  const memory = remember<string>({ ttlMs: 1000, max: 200 });
  for (let i = 0; i <= 200; i++) await memory(`${i}`, () => load(`${i}`));
  expect(load).toHaveBeenCalledTimes(201);
  await memory("1", () => load("1"));
  expect(load).toHaveBeenCalledTimes(201);
  await memory("0", () => load("0"));
  expect(load).toHaveBeenCalledTimes(202);
});

test("does not ask a slow service again if told so, but still after an error", async () => {
  const slow = setup(["hangs"], { retryLate: false });
  expect(await outcome(slow.request(URL_WITH_ADDRESS))).toBe(
    "failed: photon: no answer in time",
  );
  expect(slow.fetch).toHaveBeenCalledTimes(1);

  const broken = setup([status(500), ok()], { retryLate: false });
  expect(await outcome(broken.request(URL_WITH_ADDRESS))).toBe("fine");
});
