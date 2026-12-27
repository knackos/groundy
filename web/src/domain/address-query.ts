import { nearestPoint, type LatLon } from "./geo";
import { normalise } from "./place-name";

export type Address = {
  street: string;
  houseNumber?: string;
  postalCode?: string;
  town: string;
  district?: string;
  state?: string;
  at: LatLon;
};

export type AddressHit = Address & {
  precision: "house" | "street";
  /** The number that was entered, if only its street was found. */
  missingNumber?: string;
  /** `false` if the address is only similar to what was entered. */
  matches: boolean;
};

type AddressQuery = {
  postalCode?: string;
  houseNumber?: string;
  words: string[];
};

export const MAX_INPUT = 120;
const MIN_LENGTH = 2;
const MAX_ADDRESSES = 10;
/** "55-57" and "12/1", which `normalise` would take apart. */
const NUMBER_RANGE =
  /(?<![\p{L}\d])(\d{1,4}\s?[a-z]?)\s*([-–/])\s*(\d{1,4}\s?[a-z]?)(?![\p{L}\d])/iu;
const POSTAL_CODE = /\b(?:d ?)?(\d{5})\b/;
/** As in "Straße des 17. Juni". */
const MONTHS =
  /^(januar|februar|maerz|april|mai|juni|juli|august|september|oktober|november|dezember)$/;
const COUNTRY = ["deutschland", "germany"];

/** Splits an address into its parts, or `null` if there is too little to search for. */
export function parseAddressQuery(input: string): AddressQuery | null {
  let text = input.slice(0, MAX_INPUT);
  const range = NUMBER_RANGE.exec(text);
  let houseNumber = range ? plainNumber(range[0]) : undefined;
  if (range) text = text.replace(range[0], " ");

  text = normalise(text);
  const postalCode = POSTAL_CODE.exec(text)?.[1];
  text = text.replace(POSTAL_CODE, " ").trim();
  if (!postalCode && text.length < MIN_LENGTH) return null;

  const words = text.split(/\s+/).filter((word) => word !== "");
  const at = words.findLastIndex(
    (word, index) => /^\d/.test(word) && !MONTHS.test(words[index + 1] ?? ""),
  );
  if (!houseNumber && at >= 0) {
    const letter = /^\d+$/.test(words[at] ?? "")
      ? /^[a-z]$/.exec(words[at + 1] ?? "")?.[0]
      : undefined;
    houseNumber = `${words[at]}${letter ?? ""}`;
    words.splice(at, letter ? 2 : 1);
  }
  return {
    ...(postalCode && { postalCode }),
    ...(houseNumber && { houseNumber }),
    words: words.map(writtenOut),
  };
}

/**
 * Address services answer generously. This tells what was entered from what is only similar, and
 * makes one hit of several entries for the same address. Of these it takes the one closest to
 * `near`, or else the first.
 */
export function judgeAddresses(
  input: string,
  found: Address[],
  near?: LatLon,
): AddressHit[] {
  const query = parseAddressQuery(input);
  if (!query) return [];
  const hits = new Map<string, AddressHit>();
  for (const address of near ? byDistance(found, near) : found) {
    const { street, houseNumber, postalCode, town } = address;
    const key = JSON.stringify([
      streetText(street),
      houseNumber,
      postalCode,
      town,
    ]);
    if (!hits.has(key)) hits.set(key, judge(address, query));
  }
  const all = [...hits.values()];
  const matching = all.filter((hit) => hit.matches);
  const houseFound = matching.some((hit) => hit.precision === "house");
  return [...matching, ...all.filter((hit) => !hit.matches)]
    .filter((hit) => !houseFound || hit.precision === "house")
    .slice(0, MAX_ADDRESSES);
}

/** Keeps a number that was not found, so that a search for the label has the same result. */
export function addressLabel(hit: AddressHit): string {
  const number = hit.houseNumber ?? hit.missingNumber;
  const street = number ? `${hit.street} ${number}` : hit.street;
  const town = hit.postalCode ? `${hit.postalCode} ${hit.town}` : hit.town;
  return `${street}, ${town}`;
}

function judge(address: Address, query: AddressQuery): AddressHit {
  const isHouse = address.houseNumber !== undefined;
  const matches =
    fitsWords(address, query.words) &&
    (!query.postalCode || query.postalCode === address.postalCode) &&
    (!isHouse || sameNumber(query.houseNumber, address.houseNumber));
  return {
    ...address,
    precision: isHouse ? "house" : "street",
    ...(matches &&
      !isHouse &&
      query.houseNumber && { missingNumber: query.houseNumber }),
    matches,
  };
}

/** The street must be there as a whole. Every other word must say where it is. */
function fitsWords(address: Address, words: string[]): boolean {
  const { street, town, district, state } = address;
  const wanted = streetText(street);
  const place = new Set([
    ...COUNTRY,
    ...[town, district, state].flatMap((text) =>
      normalise(text ?? "")
        .split(" ")
        .map(writtenOut),
    ),
  ]);
  return words.some((_, start) =>
    words.some((_, last) => {
      const end = last + 1;
      return (
        words.slice(start, end).join("") === wanted &&
        words.toSpliced(start, end - start).every((word) => place.has(word))
      );
    }),
  );
}

/** Without spaces: "Leopold Straße" is Leopoldstraße. */
const streetText = (street: string) =>
  normalise(street).split(" ").map(writtenOut).join("");

const writtenOut = (word: string) => word.replace(/str$/, "strasse");

const plainNumber = (text: string) =>
  text.toLowerCase().replace(/\s/g, "").replace("–", "-");

/** One house can carry a range of numbers. */
function sameNumber(entered: string | undefined, found = ""): boolean {
  if (!entered) return false;
  const number = plainNumber(found);
  return number === entered || number.split(/[-,;]/).includes(entered);
}

const byDistance = (found: Address[], near: LatLon) =>
  found
    .map((address) => ({
      address,
      metres: nearestPoint(near, { type: "point", at: address.at }).metres,
    }))
    .toSorted((a, b) => a.metres - b.metres)
    .map(({ address }) => address);
