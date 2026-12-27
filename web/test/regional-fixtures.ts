import { readFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import { fixture } from "./fixtures";

export const fixtureBytes = (name: string): Uint8Array =>
  new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));

/** The register as Destatis delivers it: a ZIP that also holds a note and a description. */
export function registerZip(
  edit: (lines: string[]) => string[] = (lines) => lines,
): Uint8Array {
  const lines = fixture("regional/register.txt").trimEnd().split("\r\n");
  return zipSync({
    "Hinweise.txt": strToU8("Erscheinungsmonat: Januar 2026"),
    "GV100AD_31122025.txt": strToU8(`${edit(lines).join("\r\n")}\r\n`),
  });
}

export const HTML = strToU8("<!doctype html><html>Captcha</html>");

/** The yearly editions of the register with their figures. 2017 came in Latin-1 as .ASC. */
export function editionZip(
  year: number,
  edit: (line: string) => string = (line) => line,
): Uint8Array {
  const lines = fixture("regional/inhabitants.txt")
    .split("\r\n")
    .filter((line) => line.startsWith(`60${year}`))
    .map(edit);
  const text = `${lines.join("\r\n")}\r\n`;
  return year === 2017
    ? zipSync({ "GV100AD_311217.ASC": strToU8(text, true) })
    : zipSync({ [`GV100AD_3112${year}.txt`]: strToU8(text) });
}

const RECORDED: [RegExp, string][] = [
  [/zr-alo-bl/, "rates-states.xlsx"],
  [/kreise-arbeitslosenquoten/, "rates-districts.xlsx"],
  [/Kreis=M%C3%BCnchen%2C/, "rate-munich.csv"],
  [/Kreis=Kiel%2C/, "rate-kiel.csv"],
  [/52411-0160/, "insolvencies.csv"],
  [/demo_r_pjanind3/, "age-districts.json"],
  [/demo_r_pjanind2/, "age-states.json"],
  [/nama_10r_3gdp/, "gdp-districts.json"],
  [/nama_10r_2gdp/, "gdp-states.json"],
];

/** The recorded answer for an address of the regional catalogue. */
export function regionalBody(url: string): Uint8Array {
  const year = /GV100AD3112(\d{4})\.zip/.exec(url)?.[1];
  if (year) return editionZip(Number(year));
  const file = RECORDED.find(([pattern]) => pattern.test(url))?.[1];
  if (!file) throw new Error(`no recorded answer for ${url}`);
  return fixtureBytes(`regional/${file}`);
}
