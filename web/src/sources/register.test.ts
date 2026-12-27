import { strToU8 } from "fflate";
import { describe, expect, test } from "vitest";
import { fixtureBytes, HTML, registerZip } from "../../test/regional-fixtures";
import { SourceFormatError } from "./format";
import {
  parseNutsCodes,
  parsePostalCodes,
  parseRegister,
  STATE_NUTS,
} from "./register";

describe("parseRegister", () => {
  const { asOf, regions } = parseRegister(registerZip());
  const find = (key: string) => regions.find((region) => region.key === key);

  test("reads the date and a municipality", () => {
    expect(asOf).toBe("2025-12-31");
    expect(find("09162000")).toEqual({
      key: "09162000",
      level: "municipality",
      name: "München, Landeshauptstadt",
      parentKey: "09162",
      postalCode: "80313",
      inhabitants: 1_505_005,
    });
  });

  test("reads districts and states, but no levels in between", () => {
    expect(find("01002")).toMatchObject({ level: "district", parentKey: "01" });
    expect(find("01")).toMatchObject({
      level: "state",
      name: "Schleswig-Holstein",
      parentKey: "DE",
    });
    const count = (level: string) =>
      regions.filter((region) => region.level === level).length;
    expect([count("state"), count("district"), count("municipality")]).toEqual([
      6, 14, 25,
    ]);
  });

  test("leaves out areas that belong to no district, such as border waters", () => {
    expect(
      regions.filter((region) => /^\d\d000\d{3}$/.test(region.key)),
    ).toEqual([]);
  });

  test("a register that is cut off is a format error", () => {
    const cut = registerZip((lines) => [
      ...lines.slice(0, -1),
      lines.at(-1)?.slice(0, 60) ?? "",
    ]);
    expect(() => parseRegister(cut)).toThrow(SourceFormatError);
  });
});

test("parseNutsCodes assigns the NUTS code to each district", () => {
  const codes = parseNutsCodes(fixtureBytes("regional/districts.xlsx"));
  expect(codes.get("01002")).toBe("DEF02");
  expect(codes.get("09162")).toBe("DE212");
  expect(codes.has("01")).toBe(false);
});

describe("parsePostalCodes", () => {
  const pairs = parsePostalCodes(fixtureBytes("regional/streets.csv"));
  const municipalities = (postalCode: string) =>
    pairs
      .filter((pair) => pair.postalCode === postalCode)
      .map((pair) => pair.regionKey);

  test("lists each municipality of a postcode once", () => {
    expect(municipalities("80331")).toEqual(["09162000"]);
    expect(municipalities("01945")).toHaveLength(11);
    expect(new Set(municipalities("01945")).size).toBe(11);
  });

  test("copes with commas and quotes in street names", () => {
    expect(municipalities("93051")).toEqual(["09362000"]);
  });

  test("renamed columns are a format error", () => {
    expect(() => parsePostalCodes(strToU8("Name,Plz\nA,80331\n"))).toThrow(
      SourceFormatError,
    );
  });
});

test("an HTML page is a format error in every reader", () => {
  expect(() => parseRegister(HTML)).toThrow(SourceFormatError);
  expect(() => parseNutsCodes(HTML)).toThrow(SourceFormatError);
  expect(() => parsePostalCodes(HTML)).toThrow(SourceFormatError);
});

test("every state has its own NUTS code", () => {
  expect(Object.keys(STATE_NUTS)).toHaveLength(16);
  expect(new Set(Object.values(STATE_NUTS)).size).toBe(16);
});
