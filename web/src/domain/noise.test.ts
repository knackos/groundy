import { describe, expect, test, vi } from "vitest";
import {
  combine,
  higher,
  levelAround,
  type NoiseBand,
  type NoiseLevel,
} from "./noise";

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

describe("the level at a point or close to it", () => {
  const ask = (at: NoiseLevel, near: NoiseLevel) =>
    vi.fn((withinMetres: number) =>
      Promise.resolve(withinMetres === 0 ? at : near),
    );

  test.each([band(55), "unavailable"] as const)(
    "does not look around if the point has the answer %j",
    async (level) => {
      const asked = ask(level, band(70));
      expect(await levelAround(asked)).toEqual(level);
      expect(asked).toHaveBeenCalledTimes(1);
    },
  );
  test("says that the level is from close by", async () => {
    const asked = ask("unmapped", band(65));
    expect(await levelAround(asked)).toEqual({ ...band(65), withinMetres: 10 });
    expect(asked.mock.calls).toEqual([[0], [10]]);
  });
  test("is unmapped only if there is nothing close by either", async () => {
    expect(await levelAround(ask("unmapped", "unmapped"))).toBe("unmapped");
  });
  test("is unavailable if looking around failed", async () => {
    expect(await levelAround(ask("unmapped", "unavailable"))).toBe(
      "unavailable",
    );
  });
});
