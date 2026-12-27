import { expect, test } from "vitest";
import { addMonths, quarterStart } from "./period";

test("addMonths crosses year boundaries in both directions", () => {
  expect(addMonths("2026-11-01", 3)).toBe("2027-02-01");
  expect(addMonths("2026-01-01", -1)).toBe("2025-12-01");
  expect(addMonths("2026-04-01", -120)).toBe("2016-04-01");
});

test("quarterStart maps every month to the first month of its quarter", () => {
  expect(quarterStart("2026-01-01")).toBe("2026-01-01");
  expect(quarterStart("2026-06-01")).toBe("2026-04-01");
  expect(quarterStart("2026-12-01")).toBe("2026-10-01");
});
