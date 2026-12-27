import { expect, test } from "vitest";
import { parsePlaceQuery } from "./place-query";

test.each([
  [" 80331 ", { postalCode: "80331", words: [] }],
  ["80331 München", { postalCode: "80331", words: ["muenchen"] }],
  ["Bad Tölz, 83646", { postalCode: "83646", words: ["bad", "toelz"] }],
  ["D-80331", { postalCode: "80331", words: [] }],
  ["D80331 München", { postalCode: "80331", words: ["muenchen"] }],
  ["8033", { words: ["8033"] }],
  ["Bad  Tölz", { words: ["bad", "toelz"] }],
  ["ü", { words: ["ue"] }],
  ["k", null],
  ["%_%", null],
])("%j", (input, expected) => {
  expect(parsePlaceQuery(input)).toEqual(expected);
});

test("looks at the first 80 characters only", () => {
  expect(parsePlaceQuery("a".repeat(10_000))).toEqual({
    words: ["a".repeat(80)],
  });
});
