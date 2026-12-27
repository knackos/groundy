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

const STATES = [
  "Baden-Württemberg",
  "Bayern",
  "Berlin",
  "Brandenburg",
  "Bremen",
  "Hamburg",
  "Hessen",
  "Mecklenburg-Vorpommern",
  "Niedersachsen",
  "Nordrhein-Westfalen",
  "Rheinland-Pfalz",
  "Saarland",
  "Sachsen",
  "Sachsen-Anhalt",
  "Schleswig-Holstein",
  "Thüringen",
];

/** Whether the input is only a place or its region, and not an address that also names one. */
export function isWholePlace(
  input: string,
  hits: { name: string; district: string; state: string }[],
): boolean {
  const query = parsePlaceQuery(input);
  if (!query) return false;
  const text = query.words.join(" ");
  if (text === "") return true;
  return hits.some((hit) => {
    const name = `${normalise(hit.name)} `;
    const district = normalise(hit.district);
    const state = normalise(hit.state);
    const regions = [district, state, `${district} ${state}`];
    if (regions.includes(text)) return true;
    return query.words.some((_, index) => {
      const start = query.words.slice(0, index + 1).join(" ");
      const rest = query.words.slice(index + 1).join(" ");
      return (
        name.startsWith(`${start} `) && (rest === "" || regions.includes(rest))
      );
    });
  });
}

/** "Neuenkirchen Niedersachsen": the state at the end and what comes before it. */
export function splitState(
  input: string,
): { rest: string; state: string } | null {
  const text = normalise(input.slice(0, MAX_LENGTH));
  for (const state of STATES) {
    const end = ` ${normalise(state)}`;
    if (text.endsWith(end)) return { rest: text.slice(0, -end.length), state };
  }
  return null;
}
