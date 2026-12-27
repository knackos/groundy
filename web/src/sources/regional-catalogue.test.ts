import { describe, expect, test } from "vitest";
import { at } from "../../test/fixtures";
import { editionZip, HTML, regionalBody } from "../../test/regional-fixtures";
import { SourceFormatError } from "./format";
import { REGIONAL_CATALOGUE } from "./regional-catalogue";
import { parseInhabitants } from "./register";

const read = (id: string, region: string) => {
  const definition = REGIONAL_CATALOGUE.find((one) => one.id === id);
  if (!definition) throw new Error(`no definition ${id}`);
  const series = definition.parse(definition.urls.map(regionalBody));
  return series.find((one) => one.region === region)?.points ?? [];
};

describe.each(REGIONAL_CATALOGUE)("$id", (definition) => {
  test("the recorded answer lies within the plausible range", () => {
    const series = definition.parse(definition.urls.map(regionalBody));
    const values = series.flatMap((one) => one.points.map((p) => p.value));
    expect(values.length).toBeGreaterThan(30);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(definition.min);
    expect(Math.max(...values)).toBeLessThanOrEqual(definition.max);
  });

  test("an HTML answer with status 200 is a format error", () => {
    expect(() => definition.parse(definition.urls.map(() => HTML))).toThrow(
      SourceFormatError,
    );
  });
});

test("median age of districts, states and Germany", () => {
  expect(read("median_age.districts", "DEF02").at(-1)).toMatchObject({
    period: "2025-01-01",
    value: 40.1,
  });
  expect(at(read("median_age.states", "DEF"), "2025-01-01").value).toBe(47.5);
  expect(read("median_age.states", "DE").length).toBeGreaterThan(10);
});

test("GDP per inhabitant of districts and states", () => {
  const district = read("gdp_per_capita.districts", "DEF02");
  expect(district.at(-1)).toMatchObject({
    period: "2023-01-01",
    value: 58_400,
  });
  expect(read("gdp_per_capita.states", "DEF").at(-1)).toMatchObject({
    period: "2024-01-01",
    value: 43_100,
  });
});

test("regions of other countries are left out", () => {
  expect(read("gdp_per_capita.districts", "AT130")).toEqual([]);
});

describe("inhabitants", () => {
  test("municipalities over the years", () => {
    const munich = read("inhabitants", "09162000");
    expect(munich).toHaveLength(8);
    expect(at(munich, "2017-01-01").value).toBe(1_456_039);
    expect(at(munich, "2024-01-01").value).toBe(1_505_005);
  });

  test("higher levels are the sum of their municipalities", () => {
    const [one] = parseInhabitants([editionZip(2024)]).filter(
      (series) => series.region === "09162",
    );
    expect(one?.points).toEqual([
      { period: "2024-01-01", value: 1_505_005, provisional: false },
    ]);
    const total = (region: string) =>
      at(read("inhabitants", region), "2024-01-01").value;
    expect(total("DE")).toBe(
      ["01", "03", "05", "09", "12", "13"].reduce(
        (sum, state) => sum + (read("inhabitants", state).at(-1)?.value ?? 0),
        0,
      ),
    );
  });

  test("a place that no longer exists has no series", () => {
    const series = parseInhabitants([
      editionZip(2023),
      editionZip(2024, (line) =>
        line.slice(10, 18) === "09184112" ? "" : line,
      ),
    ]);
    expect(series.some((one) => one.region === "09184112")).toBe(false);
    expect(series.some((one) => one.region === "09184")).toBe(false);
  });

  test("Eisenach counts towards the Wartburgkreis before the merger of 2021", () => {
    // Aschheim and Munich stand in for the two districts.
    const rename = (line: string) =>
      line
        .replace(/^(60\d{8})09184112/, "$116056000")
        .replace(/^(60\d{8})09162000/, "$116063105");
    const series = parseInhabitants([
      editionZip(2020, rename),
      editionZip(2024, (line) =>
        rename(line).startsWith("602024123116056") ? "" : rename(line),
      ),
    ]);
    const district = series.find((one) => one.region === "16063");
    const aschheim = read("inhabitants", "09184112");
    expect(at(district?.points ?? [], "2020-01-01").value).toBe(
      1_488_202 + at(aschheim, "2020-01-01").value,
    );
  });
});

test.each([
  ["inhabitants", "2024-01-01"],
  ["gdp_per_capita.districts", "2023-01-01"],
])("%s of the latest published year are not called outdated", (id, latest) => {
  // Checked on 2026-12-27: no newer year was published. Leaves three months for the next one.
  const age = (Date.parse("2027-03-27") - Date.parse(latest)) / 86_400_000;
  const definition = REGIONAL_CATALOGUE.find((entry) => entry.id === id);
  expect(definition?.staleAfterDays).toBeGreaterThan(age);
});
