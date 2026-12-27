import { expect, test } from "vitest";
import { at, fixture } from "../../test/fixtures";
import { parseBundesbankCsv } from "./bundesbank";
import { SourceFormatError } from "./format";

test("reads values, decimal commas and the provisional flag", () => {
  const points = parseBundesbankCsv(fixture("bundesbank-mortgage-rate.csv"));
  expect(points[0]).toEqual({
    period: "2003-01-01",
    value: 5.32,
    provisional: false,
  });
  expect(at(points, "2026-10-01")).toEqual({
    period: "2026-10-01",
    value: 4.26,
    provisional: true,
  });
  expect(points).toHaveLength(286); // January 2003 to October 2026
});

test("missing and non-numeric values are gaps, never 0", () => {
  const points = parseBundesbankCsv(
    "2026-08;4,01;\r\n2026-09;;\r\n2026-10;k.A.;\r\n2026-11;.;\r\n2026-12;-0,5;\r\n",
  );
  expect(points.map((p) => [p.period, p.value])).toEqual([
    ["2026-08-01", 4.01],
    ["2026-12-01", -0.5],
  ]);
});

test("rows arrive sorted by period", () => {
  const points = parseBundesbankCsv("2026-02;2;\n2026-01;1;\n");
  expect(points.map((p) => p.value)).toEqual([1, 2]);
});

test.each([
  ["empty text", ""],
  ["an HTML error page", "<!DOCTYPE html><html><body>Fehler</body></html>"],
  ["only gaps", "2026-11;.;\n"],
  ["the same month twice", "2026-11;1;\n2026-11;2;\n"],
  ["an impossible month", "2026-13;1;\n"],
])("rejects %s", (_, text) => {
  expect(() => parseBundesbankCsv(text)).toThrow(SourceFormatError);
});
