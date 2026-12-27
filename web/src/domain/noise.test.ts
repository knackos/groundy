import { describe, expect, test } from "vitest";
import { combine, higher, type NoiseBand } from "./noise";

const band = (from: number, to: number | null = from + 4): NoiseBand => ({
  from,
  to,
});

test("the higher band counts", () => {
  expect(higher([band(55), band(65), band(60)])).toEqual(band(65));
  expect(higher([band(75, null), band(70)])).toEqual(band(75, null));
  expect(higher([])).toBeNull();
});

describe("the level of two layers", () => {
  test("is the higher band", () => {
    expect(combine([band(55), band(65)])).toEqual(band(65));
    expect(combine([null, band(55)])).toEqual(band(55));
  });
  test("is unavailable as soon as one failed, because the other may be too low", () => {
    expect(combine([band(55), "failed"])).toBe("unavailable");
    expect(combine([null, "failed"])).toBe("unavailable");
  });
  test("is unmapped only if both answered without a band", () => {
    expect(combine([null, null])).toBe("unmapped");
  });
});
