import { FIXTURE_FILES } from "@/read/fixture-reader";
import { CATALOGUE } from "@/sources/catalogue";
import { fixture } from "./fixtures";

export { FIXTURE_FILES };

/** The recorded answer for the address of a sourced indicator. */
export function fixtureBody(url: string): string {
  const definition = CATALOGUE.find((candidate) => candidate.url === url);
  if (!definition) throw new Error(`no recorded answer for ${url}`);
  return fixture(FIXTURE_FILES[definition.indicator]);
}
