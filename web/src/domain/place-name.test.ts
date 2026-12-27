import { expect, test } from "vitest";
import { normalise } from "./place-name";

test.each([
  ["Köln", "koeln"],
  ["KÖLN", "koeln"],
  ["Weißenburg i.Bay.", "weissenburg i bay"],
  ["  Bautzen / Budyšin, Stadt ", "bautzen budysin stadt"],
  ["Mu\u0308nchen", "muenchen"],
  ["%_'", ""],
])("%s becomes %s", (name, expected) => {
  expect(normalise(name)).toBe(expected);
});
