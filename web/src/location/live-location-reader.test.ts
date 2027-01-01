import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Climate } from "@/read/location-reader";
import { LiveLocationReader } from "./live-location-reader";

const recorded = (name: string) =>
  readFileSync(
    new URL(`../../test/fixtures/location/${name}.json`, import.meta.url),
    "utf8",
  );
const MUNICH = { lat: 48.1402, lon: 11.56 };

function setup(body: string, readClimate = () => Promise.resolve<Climate>({})) {
  const log = vi.fn<(error: unknown) => void>();
  const fetch = vi.fn<typeof globalThis.fetch>(() =>
    Promise.resolve(new Response(body)),
  );
  const reader = new LiveLocationReader({
    fetch,
    addressSearchUrl: "https://addresses.example/api/",
    overpassUrl: "https://map.example/interpreter",
    noiseUrl: "https://noise.example/MapServer",
    readClimate,
    log,
  });
  return { fetch, reader, log };
}

test("town and facilities of a point come from one request", async () => {
  const { fetch, reader } = setup(recorded("overpass-munich"));
  const [townKey, facilities] = await Promise.all([
    reader.getTownKey(MUNICH),
    reader.getFacilities(MUNICH, { exact: false }),
  ]);
  expect(townKey).toBe("09162000");
  expect(facilities.found.map(({ kind }) => kind)).toContain("railway");
  expect(facilities.missing).toEqual([
    "motorway",
    "main_road",
    "fuel",
    "large_building",
  ]);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("the point is sent in the body, not in the address", async () => {
  const { fetch, reader } = setup(recorded("overpass-munich"));
  await reader.getTownKey(MUNICH);
  const [url, init] = fetch.mock.calls[0] ?? [];
  expect(url).toBe("https://map.example/interpreter");
  expect(init?.method).toBe("POST");
  expect((init?.body as URLSearchParams).get("data")).toContain(
    "48.140200,11.560000",
  );
});

test("finds and judges addresses, and asks once for the same input", async () => {
  const { fetch, reader } = setup(recorded("photon-house"));
  const input = "Leopoldstraße 50, 80802 München";
  expect(await reader.findAddresses(input)).toMatchObject([
    { matches: true, precision: "house" },
  ]);
  const near = { lat: 48.1579472, lon: 11.5851421 };
  expect((await reader.findAddresses(input, near))[0]?.at).toEqual(near);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0]?.[0]).toMatch(/^https:\/\/addresses\.example\//);
});

test("does not ask for an input without words", async () => {
  const { fetch, reader } = setup(recorded("photon-house"));
  expect(await reader.findAddresses("%")).toEqual([]);
  expect(fetch).not.toHaveBeenCalled();
});

test("names the source of an unusable answer, and nothing else", async () => {
  const { reader } = setup("<html>Leopoldstraße 48.1402</html>");
  await expect(reader.findAddresses("Leopoldstraße")).rejects.toThrow(
    /^photon: the answer is not JSON$/,
  );
  await expect(reader.getTownKey(MUNICH)).rejects.toThrow(
    /^overpass: the answer is not JSON$/,
  );
});

test("gives a busy map server two seconds before asking again", async () => {
  vi.useFakeTimers();
  try {
    const { fetch, reader } = setup(recorded("overpass-munich"));
    fetch.mockResolvedValueOnce(new Response("", { status: 429 }));
    const townKey = reader.getTownKey(MUNICH);
    await vi.advanceTimersByTimeAsync(1999);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await townKey).toBe("09162000");
  } finally {
    vi.useRealTimers();
  }
});

describe("noise", () => {
  const layers = JSON.parse(recorded("noise-leopoldstrasse")) as Record<
    string,
    unknown
  >;
  const layerOf = (url: unknown) =>
    /(\d+)\/query$/.exec(String(url))?.[1] ?? "";

  /** Answers like the recording, except for the layers in `other`. */
  function noise(other: Record<string, () => Promise<Response>> = {}) {
    const all = setup("");
    all.fetch.mockImplementation((url) => {
      const layer = layerOf(url);
      return (
        other[layer]?.() ??
        Promise.resolve(new Response(JSON.stringify(layers[layer])))
      );
    });
    const asked = () => all.fetch.mock.calls.map(([url]) => layerOf(url));
    return { ...all, asked };
  }

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function finish<T>(promise: Promise<T>): Promise<T> {
    await vi.advanceTimersByTimeAsync(60_000);
    return promise;
  }
  const down = () => Promise.resolve(new Response("", { status: 500 }));

  test("takes both layers for the day and both for the night", async () => {
    const { reader, asked, fetch } = noise();
    expect(await finish(reader.getNoise(MUNICH, "road"))).toEqual({
      day: { from: 60, to: 64 },
      night: { from: 50, to: 54 },
    });
    expect(asked().toSorted()).toEqual(["4110", "4120", "4210", "4220"]);
    for (const [url, init] of fetch.mock.calls) {
      expect(url).toMatch(/^https:\/\/noise\.example\/MapServer\/\d+\/query$/);
      expect(init?.method).toBe("POST");
    }
  });

  test("a failed layer takes only its period away and is asked again later", async () => {
    const other: Record<string, () => Promise<Response>> = { 4210: down };
    const { reader, asked, fetch, log } = noise(other);
    expect(await finish(reader.getNoise(MUNICH, "road"))).toEqual({
      day: "unavailable",
      night: { from: 50, to: 54 },
    });
    expect(log.mock.calls.map(([error]) => String(error))).toEqual([
      "SourceError: uba: HTTP status 500",
    ]);

    delete other["4210"];
    fetch.mockClear();
    expect((await finish(reader.getNoise(MUNICH, "road"))).day).toEqual({
      from: 60,
      to: 64,
    });
    expect(asked()).toEqual(["4210"]);
  });

  describe("at a point inside a building", () => {
    const hamburg = JSON.parse(recorded("noise-hamburg")) as Record<
      string,
      unknown
    > & { within10: Record<string, unknown> };
    const HOUSE = { lat: 53.56081, lon: 9.95616 };

    function house(near: (layer: string) => Response | undefined) {
      const all = setup("");
      all.fetch.mockImplementation((url, init) => {
        const layer = layerOf(url);
        const isNear = (init?.body as URLSearchParams).has("distance");
        const recording = isNear ? hamburg.within10 : hamburg;
        return Promise.resolve(
          (isNear ? near(layer) : undefined) ??
            new Response(JSON.stringify(recording[layer])),
        );
      });
      return all;
    }

    test("takes the highest level within 10 m and remembers it", async () => {
      const { reader, fetch } = house(() => undefined);
      const expected = {
        day: { from: 65, to: 69, withinMetres: 10 },
        night: { from: 60, to: 64, withinMetres: 10 },
      };
      expect(await finish(reader.getNoise(HOUSE, "road"))).toEqual(expected);
      expect(fetch).toHaveBeenCalledTimes(8);
      expect(await finish(reader.getNoise(HOUSE, "road"))).toEqual(expected);
      expect(fetch).toHaveBeenCalledTimes(8);
    });

    test("is not called unmapped if looking around failed", async () => {
      const { reader } = house((layer) =>
        layer === "4210" ? new Response("", { status: 500 }) : undefined,
      );
      expect(await finish(reader.getNoise(HOUSE, "road"))).toEqual({
        day: "unavailable",
        night: { from: 60, to: 64, withinMetres: 10 },
      });
    });
  });

  test("gives up on a layer after 25 seconds, without a second attempt", async () => {
    const slow = setup("");
    slow.fetch.mockImplementation(
      (_, init) =>
        new Promise((_, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new Error("aborted"));
          });
        }),
    );
    let result: unknown;
    void slow.reader.getNoise(MUNICH, "rail").then((noise) => (result = noise));
    await vi.advanceTimersByTimeAsync(24_900);
    expect(result).toBeUndefined();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(result).toEqual({ day: "unavailable", night: "unavailable" });
    expect(slow.fetch).toHaveBeenCalledTimes(4);
  });
});

test("a missing climate does not touch the facilities", async () => {
  const { reader } = setup(recorded("overpass-munich"), () =>
    Promise.reject(new Error("no database")),
  );
  await expect(reader.getClimate(MUNICH)).rejects.toThrow("no database");
  expect(await reader.getTownKey(MUNICH)).toBe("09162000");
});
