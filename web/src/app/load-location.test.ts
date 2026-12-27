import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { LocationReader } from "@/read";
import { loadClimate, loadNoise } from "./load-location";

const reader = {
  getClimate: vi.fn<LocationReader["getClimate"]>(),
  getNoise: vi.fn<LocationReader["getNoise"]>(),
};
vi.mock("@/read", () => ({ getLocationReader: () => reader }));

const POINT = { lat: 48.1402, lon: 11.56 };
const NONE = { day: "unavailable", night: "unavailable" };

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

test("noise that takes too long is unavailable", async () => {
  reader.getNoise.mockReturnValue(new Promise(() => undefined));
  expect(await loadNoise(POINT, "road", 50)).toEqual(NONE);
});

test("noise in time is shown, and a failure is unavailable", async () => {
  const noise = { day: { from: 55, to: 59 }, night: "unmapped" } as const;
  reader.getNoise.mockResolvedValueOnce(noise);
  expect(await loadNoise(POINT, "road", 5000)).toEqual(noise);
  reader.getNoise.mockRejectedValueOnce(new Error("uba: down"));
  expect(await loadNoise(POINT, "road")).toEqual(NONE);
});

test("a climate that cannot be read is empty", async () => {
  reader.getClimate.mockRejectedValueOnce(new Error("no database"));
  expect(await loadClimate(POINT)).toEqual({});
});
