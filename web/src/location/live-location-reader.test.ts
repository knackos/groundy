import { readFileSync } from "node:fs";
import { expect, test, vi } from "vitest";
import { LiveLocationReader } from "./live-location-reader";

const recorded = (name: string) =>
  readFileSync(
    new URL(`../../test/fixtures/location/${name}.json`, import.meta.url),
    "utf8",
  );
const MUNICH = { lat: 48.1402, lon: 11.56 };

function setup(body: string) {
  const fetch = vi.fn<typeof globalThis.fetch>(() =>
    Promise.resolve(new Response(body)),
  );
  const reader = new LiveLocationReader({
    fetch,
    addressSearchUrl: "https://addresses.example/api/",
    overpassUrl: "https://map.example/interpreter",
  });
  return { fetch, reader };
}

test("town and facilities of a point come from one request", async () => {
  const { fetch, reader } = setup(recorded("overpass-munich"));
  const [townKey, facilities] = await Promise.all([
    reader.getTownKey(MUNICH),
    reader.getFacilities(MUNICH, { exact: false }),
  ]);
  expect(townKey).toBe("09162000");
  expect(facilities.found.map(({ kind }) => kind)).toContain("railway");
  expect(facilities.missing).toEqual(["motorway", "main_road", "fuel"]);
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
