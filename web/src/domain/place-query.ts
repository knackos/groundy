import { normalise } from "./place-name";

const MAX_LENGTH = 80;
const MIN_LENGTH = 2;

/** What a visitor looks for: a postcode, or words that names must contain at the start of a word. */
export type PlaceQuery = { postalCode: string } | { words: string[] };

/** `null` if the input is too short to search for. */
export function parsePlaceQuery(input: string): PlaceQuery | null {
  const text = normalise(input.slice(0, MAX_LENGTH));
  if (/^\d{5}$/.test(text)) return { postalCode: text };
  return text.length < MIN_LENGTH ? null : { words: text.split(" ") };
}
