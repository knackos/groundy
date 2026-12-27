import { expect, test } from "vitest";
import { at, fixture } from "../../test/fixtures";
import { parseEcbDailyCsv } from "./ecb";
import { SourceFormatError } from "./format";

test("keeps the last daily value of each month", () => {
  const points = parseEcbDailyCsv(fixture("ecb-deposit-rate.csv"));
  expect(points[0]?.period).toBe("2024-01-01");
  // Cut from 4.00 to 3.75 on 12 June 2024.
  expect(at(points, "2024-05-01").value).toBe(4);
  expect(at(points, "2024-06-01").value).toBe(3.75);
  expect(points.at(-1)).toMatchObject({ period: "2026-12-01", value: 2.75 });
  expect(points).toHaveLength(36);
});

test("finds columns by name and skips missing values", () => {
  const points = parseEcbDailyCsv(
    [
      "KEY,OBS_STATUS,TIME_PERIOD,OBS_VALUE,TITLE",
      'X,A,2026-01-30,2,"Deposit facility, level"',
      "X,A,2026-01-31,,",
      "X,A,2026-02-01,NaN,",
      "X,P,2026-03-02,2.5,",
    ].join("\r\n"),
  );
  expect(points).toEqual([
    { period: "2026-01-01", value: 2, provisional: false },
    { period: "2026-03-01", value: 2.5, provisional: true },
  ]);
});

test("does not depend on the order of the days", () => {
  const points = parseEcbDailyCsv(
    "TIME_PERIOD,OBS_VALUE\n2026-01-31,2\n2026-01-01,1\n",
  );
  expect(points.map((p) => p.value)).toEqual([2]);
});

test.each([
  ["empty text", ""],
  ["an HTML error page", "<html><body>Error</body></html>"],
  ["a header without rows", "KEY,TIME_PERIOD,OBS_VALUE\n"],
])("rejects %s", (_, text) => {
  expect(() => parseEcbDailyCsv(text)).toThrow(SourceFormatError);
});
