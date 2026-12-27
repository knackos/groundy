import { expect, test } from "vitest";
import { isWholePlace, parsePlaceQuery, splitState } from "./place-query";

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

const KIEL = {
  name: "Kiel, Landeshauptstadt",
  district: "Kiel, Landeshauptstadt",
  state: "Schleswig-Holstein",
};
const NEUENKIRCHEN = {
  name: "Neuenkirchen",
  district: "Diepholz",
  state: "Niedersachsen",
};

test.each([
  ["Kiel", true],
  ["24103", true],
  ["24103 Kiel", true],
  ["Kiel, Landeshauptstadt", true],
  ["Kiel Schleswig-Holstein", true],
  ["Kie", false],
  ["Musterstraße 12, 24103 Kiel", false],
  ["Kiel Holstenstraße", false],
  ["Neuenkirchen Diepholz", true],
  ["Neuenkirchen, Diepholz, Niedersachsen", true],
  ["Neuenkirchen Bayern", false],
  ["Niedersachsen", true],
  ["%", false],
])("%s is only a place: %s", (input, expected) => {
  expect(isWholePlace(input, [KIEL, NEUENKIRCHEN])).toBe(expected);
});

test("without hits only a postcode is a place", () => {
  expect(isWholePlace("99999", [])).toBe(true);
  expect(isWholePlace("Kiel", [])).toBe(false);
});

test.each([
  [
    "Neuenkirchen Niedersachsen",
    { rest: "neuenkirchen", state: "Niedersachsen" },
  ],
  ["Neustadt, Sachsen-Anhalt", { rest: "neustadt", state: "Sachsen-Anhalt" }],
  [
    "Neustadt Baden-Württemberg",
    { rest: "neustadt", state: "Baden-Württemberg" },
  ],
  ["Sachsen", null],
  ["Neuenkirchen", null],
  ["Sachsen Neustadt", null],
])("the state at the end of %s", (input, expected) => {
  expect(splitState(input)).toEqual(expected);
});
