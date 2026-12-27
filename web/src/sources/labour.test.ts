import { strToU8 } from "fflate";
import { describe, expect, test } from "vitest";
import { at } from "../../test/fixtures";
import { fixtureBytes, HTML } from "../../test/regional-fixtures";
import { SourceFormatError } from "./format";
import {
  currentRateUrl,
  parseCurrentRate,
  parseDistrictRates,
  parseStateRates,
} from "./labour";

const pointsOf = <T extends { region: string; points: unknown[] }>(
  series: T[],
  region: string,
): T["points"] => series.find((one) => one.region === region)?.points ?? [];

describe("parseDistrictRates", () => {
  const series = parseDistrictRates(
    fixtureBytes("regional/rates-districts.xlsx"),
  );
  const kiel = series.find((one) => one.region === "01002");

  test("reads the months from the header", () => {
    expect(kiel?.name).toBe("Kiel, Landeshauptstadt");
    expect(kiel?.points[0]).toEqual({
      period: "1998-01-01",
      value: 14.5,
      provisional: false,
    });
    expect(kiel?.points).toHaveLength(336);
    expect(at(kiel?.points ?? [], "2025-11-01").value).toBe(7.9);
    expect(kiel?.points.at(-1)).toMatchObject({
      period: "2025-12-01",
      value: 7.8,
    });
  });

  test("a month marked with x is a gap", () => {
    const hanau = series.find((one) => one.region === "06415");
    expect(hanau?.points.length).toBeGreaterThan(0);
    expect(hanau?.points[0]?.period).not.toBe("1998-01-01");
  });
});

test("parseStateRates reads the rate of all civilian labour force", () => {
  const series = parseStateRates(fixtureBytes("regional/rates-states.xlsx"));
  expect(series).toHaveLength(17);
  expect(pointsOf(series, "DE").at(-1)).toEqual({
    period: "2026-11-01",
    value: 6.2,
    provisional: false,
  });
  expect(pointsOf(series, "09").at(-1)).toMatchObject({
    period: "2026-11-01",
    value: 4,
  });
  // 1991 has only the other rate, that of dependent employees.
  expect(pointsOf(series, "DE")[0]).toMatchObject({
    period: "1992-01-01",
    value: 8.3,
  });
});

describe("parseCurrentRate", () => {
  test("reads the three months of the interface", () => {
    expect(parseCurrentRate(fixtureBytes("regional/rate-munich.csv"))).toEqual([
      { period: "2025-11-01", value: 5.3, provisional: false },
      { period: "2026-10-01", value: 5.5, provisional: false },
      { period: "2026-11-01", value: 5.4, provisional: false },
    ]);
  });

  test("an error message is a format error", () => {
    const error = strToU8('{"message":"Server Error","err":"501 leer"}');
    expect(() => parseCurrentRate(error)).toThrow(SourceFormatError);
  });

  test("the address contains the official name", () => {
    expect(currentRateUrl("Kiel, Landeshauptstadt")).toMatch(
      /EckwerteTabelleALOKr\?Kreis=Kiel%2C%20Landeshauptstadt$/,
    );
  });
});

test("an HTML page is a format error in every reader", () => {
  expect(() => parseDistrictRates(HTML)).toThrow(SourceFormatError);
  expect(() => parseStateRates(HTML)).toThrow(SourceFormatError);
  expect(() => parseCurrentRate(HTML)).toThrow(SourceFormatError);
});
