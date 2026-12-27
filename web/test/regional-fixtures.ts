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
