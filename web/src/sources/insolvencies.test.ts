import { strFromU8, strToU8 } from "fflate";
import { expect, test } from "vitest";
import { at } from "../../test/fixtures";
import { fixtureBytes, HTML } from "../../test/regional-fixtures";
import { SourceFormatError } from "./format";
import { parseInsolvencies } from "./insolvencies";

const BODY = fixtureBytes("regional/insolvencies.csv");
const pointsOf = (body: Uint8Array, region: string) =>
  parseInsolvencies(body).find((one) => one.region === region)?.points ?? [];

test("reads the companies of each state and adds them up for Germany", () => {
  expect(parseInsolvencies(BODY)).toHaveLength(17);
  expect(at(pointsOf(BODY, "09"), "2025-01-01").value).toBe(3316);
  expect(at(pointsOf(BODY, "01"), "2025-01-01").value).toBe(903);
  expect(at(pointsOf(BODY, "DE"), "2025-01-01").value).toBe(24_064);
  expect(pointsOf(BODY, "09")[0]).toEqual({
    period: "2003-01-01",
    value: 4818,
    provisional: false,
  });
});

test("Germany has no value for a year in which a state is missing", () => {
  const text = strFromU8(BODY, true).replace(/^2025;2706;/m, "2025;...;");
  const body = strToU8(text, true);
  expect(pointsOf(body, "08").at(-1)?.period).toBe("2024-01-01");
  expect(pointsOf(body, "DE").at(-1)?.period).toBe("2024-01-01");
  expect(pointsOf(body, "09").at(-1)?.period).toBe("2025-01-01");
});

test("another table or an HTML page is a format error", () => {
  expect(() => parseInsolvencies(HTML)).toThrow(SourceFormatError);
  const renamed = strFromU8(BODY, true).replaceAll("Bayern", "Baiern");
  expect(() => parseInsolvencies(strToU8(renamed, true))).toThrow(/Bayern/);
});
