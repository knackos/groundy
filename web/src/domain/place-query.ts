import { normalise } from "./place-name";

const MAX_LENGTH = 80;
const MIN_LENGTH = 2;
/** Also as "D80331", like on letters from abroad. */
const POSTAL_CODE = /^d?(\d{5})$/;

/**
 * What a visitor looks for. Names must contain the words at the start of a word. Next to a postcode
 * the words only choose among its places, if they fit any.
 */
export type PlaceQuery = { postalCode?: string; words: string[] };

/** `null` if the input is too short to search for. */
export function parsePlaceQuery(input: string): PlaceQuery | null {
  const text = normalise(input.slice(0, MAX_LENGTH));
  if (text.length < MIN_LENGTH) return null;
  const words = text.replace(/^d (?=\d{5}\b)/, "").split(" ");
  const at = words.findIndex((word) => POSTAL_CODE.test(word));
  if (at < 0) return { words };
  const postalCode = POSTAL_CODE.exec(words[at] ?? "")?.[1];
  return { postalCode, words: words.toSpliced(at, 1) };
}
