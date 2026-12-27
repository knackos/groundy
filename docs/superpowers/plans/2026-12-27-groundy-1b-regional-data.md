# Groundy 1b: Regional Data – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Visitors find any German municipality by name or postcode and see its figures next to those of its district, federal state and Germany.

**Architecture:** A new `regions` command loads places and postcodes. The daily import additionally handles files that contain many regions at once. The user interface still reads only through `MarketReader`, which gains place lookup and search.

**Tech Stack:** as in 1a (Next.js 16.5.3, React 19, TypeScript 6.0.3, PostgreSQL 18, `pg`, `zod`, `next-intl`, Vitest, Testcontainers, Playwright). New dependency: `fflate`, to open ZIP and XLSX files.

**Spec:** `docs/superpowers/specs/2026-12-27-groundy-part-1-design.md`

## Result of the source check (2026-12-27)

All of these were really retrieved, without credentials, unless stated otherwise.

| Data                   | Source                                                         | Levels                                                                                                              | Period                          | Terms                                             |
| ---------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------- |
| Places                 | Destatis register `GV100AD`, quarterly ZIP, fixed-width text   | all; 10,950 municipalities (plus 3 border and coastal areas without a district, left out), 400 districts, 16 states | as of 31.12.2025                | reproduction with attribution                     |
| NUTS code per district | Destatis `04-kreise.xlsx`, column `NUTS3`                      | district                                                                                                            | current                         | as above                                          |
| Postcodes              | OpenPLZ `streets.csv` (from OpenStreetMap), 55 MB              | municipality; 8,163 postcodes, 13,350 pairs                                                                         | repository last changed 2025-11 | ODbL 1.0                                          |
| `inhabitants`          | the yearly `GV100AD` editions                                  | municipality; higher levels are sums                                                                                | 31.12.2017 to 31.12.2024        | as register                                       |
| `unemployment_rate`    | Bundesagentur für Arbeit (BA): two XLSX files and an interface | country and state monthly from 1991; district monthly from 1998                                                     | see below                       | free use with attribution and link, no alteration |
| `median_age`           | Eurostat `demo_r_pjanind2`, `demo_r_pjanind3`, `MEDAGEPOP`     | country, state, district                                                                                            | district 2014 to 2025           | as in 1a                                          |
| `gdp_per_capita`       | Eurostat `nama_10r_2gdp`, `nama_10r_3gdp`, `EUR_HAB`           | country, state, district                                                                                            | district to 2023, state to 2024 | as in 1a                                          |
| `company_insolvencies` | Destatis GENESIS table 52411-0160, direct CSV download         | state; Germany is the sum                                                                                           | yearly, 2003 to 2025            | Datenlizenz Deutschland 2.0, attribution          |

**Not available, so dropped from 1b** (rule in spec section 5):

- **Business registrations, and insolvencies below state level.** The Regionaldatenbank timed out on every attempt, over both http and https. Eurostat's regional business demography has no German values. GovData.de lists registrations only for single states and cities; no nationwide file was found.
- **Purchase timing curve by district type (Kreistyp).** Dropped by the owner on 2026-12-27. The official price index by type can be downloaded, but it follows the 2024 district types, and that table is only available behind a captcha. The register's own types mostly date from 2009 and would assign wrong curves.
- **Unemployment rate per municipality.** Only counts exist. The district value is shown, labelled as such.

**Peculiarities the code must respect:**

- The BA district file is yearly (currently to December 2025). The interface returns only the latest month, the month before and the same month of the previous year. District series therefore have a **gap from January to September 2026** until the next yearly file.
- Population is based on the 2022 census from the 2024 edition on. Germany "falls" from 84,669,326 to 83,577,140 between the 2023 and 2024 editions purely because of this.
- The quarterly register of 31.12.2025 still carries the population of 31.12.2024. Only yearly editions are used for `inhabitants`.
- GENESIS rejects interface calls without an account, but offers finished tables under `https://genesis.destatis.de/genesisWS/downloads/00/tables/<table>_00.csv` without one.
- Hanau (`06415`) is a district in the BA file but not yet in the register.

## Global Constraints

- TypeScript 6.0.x. `./nextjs-guardrails/bin/verify full` must pass. No change to guardrails, CI, lint, TypeScript, Vitest or Playwright configuration without the owner's approval.
- `src/domain`, `src/sources`, `src/import` and `src/db` import nothing from `next` or `react`. Pages and components never import from `src/db`, `src/import` or `pg`.
- Code, commits and docs in English. Interface texts in German, only in `web/messages/de.json`.
- Every value shows its region, source and date. A value from a higher level is never presented as the town's own.
- No recommendation, traffic light or overall grade.
- Importing the same data twice adds no rows. One failing source does not affect the others.
- No live retrievals in tests or CI. Fixtures are shortened real answers.
- No third-party requests from the browser.

## Review Focus

- A postcode shared by several municipalities (`01945` has 11) → the visitor chooses. Never pick one silently. (Task 5)
- A name that exists several times (`Neuenkirchen`, 11 times) → every hit shows its district and state. (Task 5)
- A city that is also its own district (Kiel) → shown once, not as two identical columns. (Task 6)
- Search input with umlauts, `%`, `_`, spaces or 10,000 characters → sensible hits or a clear message, never an error page. (Task 5)
- A source that knows a district the register does not (Hanau) → that district is skipped, the other 400 are stored. (Task 3)

## File structure

| File                                                               | Responsibility                                            |
| ------------------------------------------------------------------ | --------------------------------------------------------- |
| `db/migrations/V002__regional.sql`                                 | new columns, units, indicators, sources                   |
| `web/src/sources/archive.ts`                                       | open ZIP, read XLSX sheets as rows                        |
| `web/src/sources/register.ts`                                      | register, NUTS codes, postcodes                           |
| `web/src/sources/labour.ts`                                        | the three BA formats                                      |
| `web/src/sources/insolvencies.ts`                                  | the GENESIS table of company insolvencies                 |
| `web/src/sources/regional-catalogue.ts`                            | the regional definitions                                  |
| `web/src/db/region-store.ts`                                       | write places and postcodes                                |
| `web/src/import/download.ts`                                       | `download`, moved out of `run-import.ts`, returning bytes |
| `web/src/import/run-regions.ts`, `run-regional-import.ts`          | the two procedures                                        |
| `web/src/app/search/page.tsx`, `web/src/app/places/[key]/page.tsx` | search results, place page                                |
| `web/src/components/place-search.tsx`, `place-table.tsx`           | their parts                                               |

---

### Task 1: Places and postcodes

**Files:**

- Create: `db/migrations/V002__regional.sql`, `web/src/sources/archive.ts`, `web/src/sources/register.ts`, `web/src/db/region-store.ts`, `web/src/import/download.ts`, `web/src/import/run-regions.ts`
- Modify: `web/src/import/cli.ts`, `web/src/import/run-import.ts`, `web/package.json`, `compose.yaml`
- Test: `archive.test.ts`, `register.test.ts`, `region-store.test.ts`, `run-regions.test.ts`; fixtures in `web/test/fixtures/regional/`

**Interfaces – produces:**

```ts
// archive.ts
unzip(body: Uint8Array): Map<string, Uint8Array>
readSheet(body: Uint8Array, sheet: string): Map<string, string>[]   // one map per row: column letter -> text
// register.ts
type RegisterRegion = { key: string; level: "state" | "district" | "municipality"; name: string; parentKey: string; postalCode: string | null; inhabitants: number | null }
parseRegister(body: Uint8Array): { asOf: string; regions: RegisterRegion[] }
parseNutsCodes(body: Uint8Array): Map<string, string>              // district key -> NUTS 3
parsePostalCodes(body: Uint8Array): { postalCode: string; regionKey: string }[]
STATE_NUTS: Record<string, string>                                 // "01" -> "DEF", 16 entries
// region-store.ts
replaceRegions(client: PoolClient, input: { asOf: string; regions: RegisterRegion[]; nuts: Map<string, string>; postalCodes: { postalCode: string; regionKey: string }[] }): Promise<{ added: number; closed: number }>
// download.ts
download(url: string, deps: { fetch: typeof fetch; retryDelayMs?: number }): Promise<Uint8Array>
```

**Decisions:**

- Migration: `region` gains `nuts_code text`, `search_name text not null default ''` and `inhabitants integer` (for ordering hits only). Units gain `persons`, `years`, `eur`, `cases`. New sources: `destatis`, `labour_agency`, `openplz`.
- New indicators (unit, decimals, flat threshold): `inhabitants` (persons, 0, 0), `unemployment_rate` (percent, 1, 0.2), `median_age` (years, 1, 0.2), `gdp_per_capita` (eur, 0, 500), `company_insolvencies` (cases, 0, 0).
- Register record types: `10` state, `40` district, `60` municipality. Zero-based positions in type `60`: key 10–18, name 22–72, inhabitants 139–150, postcode 165–170. The state is the parent of a district; record types `20`, `30` and `50` are ignored.
- `search_name` comes from `normalise(text: string): string` in `web/src/domain/place-name.ts`: lower case, `ä→ae`, `ö→oe`, `ü→ue`, `ß→ss`, remaining accents removed, everything else that is not a letter or digit becomes one space, trimmed.
- A place missing from a newer register gets `valid_to = asOf`. It is not deleted. A changed name or parent updates the row.
- Postcodes are the union of OpenPLZ and the register's own postcode. Unknown keys are skipped.
- Command `regions` (`pnpm market:regions`, Compose service `regions`), separate from the daily import because of the 55 MB file. It takes the same advisory lock. If any of the downloads fails, nothing changes.

- [x] **Step 1:** Record shortened fixtures: register with Schleswig-Holstein's Kiel, both Munich districts, all `Neuenkirchen` and all municipalities of `01945`; `kreise.xlsx` and `streets.csv` cut to the same places.
- [x] **Step 2:** Write the tests:
  - `parseRegister`: `asOf` is `2025-12-31`; `09162000` is `München, Landeshauptstadt`, parent `09162`, postcode `80313`, 1,505,005 inhabitants.
  - `parseNutsCodes`: `01002` → `DEF02`. `parsePostalCodes`: `80331` → only `09162000`; `01945` → 11 keys; duplicates removed.
  - An HTML page instead of a ZIP throws `SourceFormatError` in all three.
  - `normalise("Köln")` = `koeln`, `normalise("Weißenburg i.Bay.")` = `weissenburg i bay`.
  - `replaceRegions` twice with the same input returns `{ added: 0, closed: 0 }`; without Kiel it closes Kiel and keeps its observations; a failure halfway leaves the previous state.
- [x] **Step 3:** Run `pnpm vitest run src/sources src/db src/domain src/import`, expected FAIL.
- [x] **Step 4:** Implement. `replaceRegions` works in one transaction and with `unnest`, not row by row.
- [x] **Step 5:** Run the tests, expected PASS. The existing import tests pass unchanged except for the fake `fetch` body type.
- [x] **Step 6:** Run it for real: `pnpm db:migrate`, `pnpm market:regions`. Expected: 10,950 municipalities (plus 3 border and coastal areas without a district, left out), 400 districts, 16 states; second run 0 added, 0 closed.
- [x] **Step 7:** Commit `feat: add places and postcodes`.

---

### Task 2: Regional source adapters

**Files:**

- Create: `web/src/sources/labour.ts`, `web/src/sources/insolvencies.ts`, `web/src/sources/regional-catalogue.ts`
- Modify: `web/src/sources/eurostat.ts`, `web/src/sources/register.ts`, `web/src/sources/catalogue.ts`
- Test: `labour.test.ts`, `insolvencies.test.ts`, `regional-catalogue.test.ts`, `eurostat.test.ts`

**Interfaces – consumes:** `readSheet`, `unzip`, `parseRegister` from Task 1.

**Interfaces – produces:**

```ts
type RegionPoints = { region: string; points: Point[] }
type RegionalIndicator = "inhabitants" | "unemployment_rate" | "median_age" | "gdp_per_capita" | "company_insolvencies"
type RegionalDefinition = {
  id: string; indicator: RegionalIndicator; source: SourceKey; urls: string[];
  regionCode: "official" | "nuts"; frequency: Frequency;
  min: number; max: number; staleAfterDays: number; attribution: string;
  parse: (bodies: Uint8Array[]) => RegionPoints[];
}
REGIONAL_CATALOGUE: RegionalDefinition[]
parseInhabitants(editions: Uint8Array[]): RegionPoints[]
parseStateRates(body: Uint8Array): RegionPoints[]
parseDistrictRates(body: Uint8Array): (RegionPoints & { name: string })[]
parseInsolvencies(body: Uint8Array): RegionPoints[]     // 16 states and "DE"
parseCurrentRate(csv: string): Point[]                  // at most three points
currentRateUrl(districtName: string): string
parseEurostatRegions(body: unknown, select: Record<string, string>): RegionPoints[]
```

`SourceKey` gains `destatis` and `labour_agency`. `IndicatorKey` gains the regional indicators.

**Decisions:**

- `inhabitants`: editions 2017 to 2024, each as `YYYY-01-01`. The 2017 file is Latin-1 and named `.ASC`, later ones are UTF-8 `.txt`. District, state and `DE` are sums of their municipalities. URLs follow `GV100ADJ/GV100AD3112<year>.zip?__blob=publicationFile`.
- BA files: country and states from `zr-alo-bl`, sheet `1.1`; districts from `kreise-arbeitslosenquoten`, sheet `Monatszahlen`, where the header holds Excel day numbers. Use the rate based on **all civilian labour force** everywhere; this is the one the interface returns. `x`, `.` and `...` mean "no value" and are skipped.
- Column letters, not positions, map values to headings, because empty cells are left out of the XLSX.
- Eurostat: districts with `geoLevel=nuts3`, keeping only codes that start with `DE`; country and states with an explicit list of 17 `geo` codes.
- `company_insolvencies`: the file is Latin-1, one row per year, four columns per state. Find columns by state name plus the heading `Insolvenzverfahren (Unternehmen)`. A year in which a state has no number yields no point for that state or for `DE`.
- Plausible ranges: inhabitants 0–100,000,000 (uninhabited areas have 0); rate 0–60; median age 20–70; GDP per capita 5,000–400,000; insolvencies 0–100,000.
- `staleAfterDays`: inhabitants 1,100; rate 100; median age 800; GDP 1,400; insolvencies 950.

- [x] **Step 1:** Record fixtures for Germany, Schleswig-Holstein, Bavaria, Kiel and Munich, plus `06415` in the BA district file.
- [x] **Step 2:** Write the tests:
  - `inhabitants`: `09162000` is 1,456,039 for 2017 and 1,505,005 for 2024.
  - `parseDistrictRates`: `01002` ends with 7.9 (`2025-11-01`) and 7.8 (`2025-12-01`); a cell with `x` yields no point.
  - `parseCurrentRate` for Munich: 5.4 (`2026-11-01`), 5.5 (`2026-10-01`), 5.3 (`2025-11-01`); the interface's error text throws `SourceFormatError`.
  - `parseStateRates`: Bavaria is 4.0 for `2026-11-01`, Germany 6.2; the row of dots for December 2026 yields no point.
  - `median_age`: `DEF02` is 40.1 for 2025. `gdp_per_capita`: `DEF02` is 58,400 for 2023, `DEF` 43,100 for 2024.
  - `company_insolvencies` for 2025: Bavaria 3,316, Schleswig-Holstein 903, Germany 24,064 as the sum; Bavaria starts in 2003 with 4,818.
  - Every definition: a missing sheet or an HTML answer throws `SourceFormatError`.
- [x] **Step 3:** Run `pnpm vitest run src/sources`, expected FAIL. **Step 4:** Implement. **Step 5:** Run again, expected PASS.
- [x] **Step 6:** Commit `feat: add regional source adapters`.

---

### Task 3: Regional import

**Files:**

- Create: `web/src/import/run-regional-import.ts`
- Modify: `web/src/import/run-import.ts`, `web/src/import/cli.ts`, `web/src/db/series-store.ts`
- Test: `run-regional-import.test.ts`, `series-store.test.ts`

**Interfaces – consumes:** `REGIONAL_CATALOGUE`, `parseCurrentRate`, `currentRateUrl`, `download`.

**Interfaces – produces:**

```ts
writeRegionalPoints(client: PoolClient, ref: { indicator: IndicatorKey; source: SourceKey | "groundy"; frequency: Frequency; formulaVersion?: number }, series: RegionPoints[], importRunId: string, recordedAt: Date): Promise<number>
importRegional(client: PoolClient, deps: ImportDependencies, definition: RegionalDefinition, runId: string): Promise<{ rowsWritten: number; skipped: string[] }>
```

**Decisions:**

- `runImport` treats a source's regional definitions like its other ones: same run, same status, same alert. `--source` accepts the new keys.
- `writeRegionalPoints` creates series and writes changed values with set-based SQL. Around 90,000 population values must not mean 90,000 queries.
- Unknown region codes are skipped and logged. If more than 2 % of the delivered regions are unknown, the definition fails.
- Completeness is checked per region, but only up to the last delivered period: the BA's yearly file must not be rejected because the interface already supplied later months.
- Interface calls: only for districts whose latest stored month is older than the previous calendar month, one after the other, 200 ms apart. A failed district does not stop the rest; more than 20 failures in a row end the loop and count as an error.

- [x] **Step 1:** Write the tests against PostgreSQL with a fake `fetch`:
  - A second run writes 0 rows.
  - Hanau is skipped, Kiel and Munich are stored, status `succeeded`.
  - 3 unknown of 10 regions → definition fails, earlier values stay.
  - After interface values for October and November 2026, importing the yearly file again succeeds and keeps them.
  - A second run in the same month makes no interface calls.
  - The labour agency answers 500 → `eurostat` and `destatis` are still `succeeded`.
- [x] **Step 2:** Run `pnpm vitest run src/import src/db`, expected FAIL. **Step 3:** Implement. **Step 4:** Run again, expected PASS.
- [x] **Step 5:** Run it for real: `pnpm market:import`, twice. Expected: all sources `succeeded`, second run 0 new rows.
- [x] **Step 6:** Commit `feat: import regional figures`.

---

### Task 4: Reading places

**Files:**

- Create: `web/src/read/region.ts`
- Modify: `web/src/read/market-reader.ts`, `fixture-reader.ts`, `series-view.ts`, `web/src/db/postgres-reader.ts`, `web/src/app/load-series.ts`
- Test: `web/src/read/market-reader.test.ts`

**Interfaces – produces:**

```ts
type RegionLevel = "country" | "state" | "district" | "municipality"
type RegionView = { key: string; name: string; level: RegionLevel }
type PlaceHit = { key: string; name: string; district: string; state: string }
type Place = { municipality: RegionView; district: RegionView; state: RegionView; country: RegionView }
interface MarketReader {
  getSeries(indicator: IndicatorKey, regionKey: string): Promise<SeriesView | null>   // unchanged
  getPlace(key: string): Promise<Place | null>
  searchPlaces(query: string): Promise<{ hits: PlaceHit[]; more: boolean }>
}
loadSeries(indicator: IndicatorKey, regionKey?: string): Promise<SeriesView | null>    // default "DE"
```

**Decisions:**

- Five digits search postcodes. Otherwise every word of the normalised query must start a word in `search_name`. Order: exact name, then inhabitants descending. At most 20 hits, `more` says whether there are others.
- A state name (`Bayern`) finds the state's municipalities, largest first.
- Queries under 2 characters after normalising return no hits. Longer input is cut to 80 characters first. `%` and `_` cannot reach SQL, because `normalise` removes them.
- `inhabitants` gets `classification: null`, because the census change would look like a trend.

- [x] **Step 1:** Extend the shared suite for both readers: `getPlace("01002000")` returns Kiel, district `01002`, state `01`, `DE`; an unknown key and a district key return `null`; `searchPlaces` finds `München` for `münchen`, `Muenchen` and `80331`; 11 hits for `01945` and for `Neuenkirchen`; `"%"`, `""` and a 10,000-character text return no hits; `getSeries("unemployment_rate", "01002000")` is `null`; `inhabitants` has no classification.
- [x] **Step 2:** Run `pnpm vitest run src/read`, expected FAIL. **Step 3:** Implement. **Step 4:** Run again, expected PASS.
- [x] **Step 5:** Commit `feat: read and search places`.

---

### Task 5: Place search

**Files:**

- Create: `web/src/components/place-search.tsx`, `web/src/app/search/page.tsx`
- Modify: `web/src/app/page.tsx`, `web/messages/de.json`, `web/src/app/globals.css`
- Test: `web/e2e/search.spec.ts`

**Interfaces – consumes:** `getMarketReader().searchPlaces`. **Produces:** `<PlaceSearch query?: string />`, address `/search?q=…`.

**Decisions:**

- A plain GET form, so it works without JavaScript and results can be linked. No suggestions while typing.
- Exactly one hit redirects to `/places/<key>`. Several hits form a list: name, district, state.
- Texts: label `Ort oder Postleitzahl`, button `Suchen`, none `Kein Ort gefunden. Bitte Schreibweise oder Postleitzahl prüfen.`, more `Es gibt weitere Treffer. Bitte genauer suchen.`
- The results page names the postcode source: `Postleitzahlen: OpenPLZ, © OpenStreetMap-Mitwirkende (ODbL)`.
- If `q` appears several times in the address, the first one counts.

- [x] **Step 1:** Write the Playwright tests: `80331` leads straight to Munich; `01945` lists 11 places; every `Neuenkirchen` shows district and state; `Xyzstadt` shows the message; `/search?q=%25`, `/search` and a 10,000-character query answer with status 200; the form works with JavaScript turned off.
- [x] **Step 2:** Run, expected FAIL. **Step 3:** Implement. **Step 4:** Run, expected PASS.
- [x] **Step 5:** Commit `feat: add place search`.

---

### Task 6: Place page and new tiles

**Files:**

- Create: `web/src/app/places/[key]/page.tsx`, `web/src/components/place-table.tsx`, `web/src/components/place-levels.ts`
- Modify: `web/src/components/tile-layout.ts`, `web/src/app/page.tsx`, `web/src/app/indicators/slugs.ts`, `web/src/components/format.ts`, `web/messages/de.json`
- Test: `place-levels.test.ts`, `tile-layout.test.ts`, `web/e2e/place.spec.ts`, `web/e2e/tiles.spec.ts`

**Interfaces – consumes:** `getPlace`, `loadSeries`. **Produces:**

```ts
placeColumns(place: Place): RegionView[]                          // most local first
mostLocal(columns: RegionView[], series: Map<string, SeriesView | null>): SeriesView | null
```

**Decisions:**

- One section per indicator: `unemployment_rate`, `inhabitants`, `median_age`, `gdp_per_capita`, `company_insolvencies`. Each has a table with one column per level, showing value and period, and the chart of the most local level that has data. Sections load independently.
- A level without a value shows `–`. If the town has none, the section says `Für <Ort> nicht verfügbar. Das Diagramm zeigt <Region> (<Ebene>).`
- `placeColumns` drops the district if its key plus `000` is the municipality's key. The city column then uses the district's values where the municipality has none.
- Charts leave the BA gap open instead of drawing a line through it: `chartFields` inserts an empty value for each missing period.
- Notes: `inhabitants` – `Stand jeweils 31.12. Ab 2024 auf Grundlage des Zensus 2022, daher nicht direkt mit den Vorjahren vergleichbar.`; `gdp_per_capita` – `In jeweiligen Preisen, nicht um die Inflation bereinigt.`; `company_insolvencies` – `Anzahl der beantragten Verfahren von Unternehmen im Jahr. Größere Länder haben naturgemäß mehr.`
- The home page gains the Germany tiles `unemployment_rate`, `inhabitants`, `median_age` and `company_insolvencies`. Stored layouts keep their order; new tiles go to the end.
- An unknown or outdated key gives 404.

- [x] **Step 1:** Write unit tests for `placeColumns` (Kiel three columns, a municipality in Landkreis München four) and `mostLocal`; extend the `chart-options` and `tile-layout` tests for the gap and the new tiles.
- [x] **Step 2:** Write the Playwright tests: Kiel shows 252.668 inhabitants, unemployment with month and the source `Bundesagentur für Arbeit` as a link, no duplicate Kiel column; a municipality in Landkreis München shows the sentence that the chart shows the district; `/places/99999999` answers 404; no CSP violation; Kiel's insolvency section shows the 903 of Schleswig-Holstein, labelled as the state; home page shows ten tiles.
- [x] **Step 3:** Run, expected FAIL. **Step 4:** Implement. **Step 5:** Run, expected PASS.
- [x] **Step 6:** Commit `feat: add place page`.

---

### Task 7: Acceptance

**Files:** Modify `README.md`, the spec (addendum after 1b), `compose.yaml` if needed.

- [x] **Step 1:** README: the `regions` command, when to run it (first start and once a quarter), the new sources and their attribution, including the ODbL notice.
- [x] **Step 2:** Spec addendum: what was dropped and why, the census break, the BA gap.
- [x] **Step 3:** Rebuild the containers and run `migrate`, `regions` and `import` in them. Look at Kiel, Munich, one small municipality and one shared postcode in the browser, also at phone width.
- [x] **Step 4:** `docker compose stop db`: the search and place pages show a message, not a crash. Start it again.
- [x] **Step 5:** Run `./nextjs-guardrails/bin/verify full`, expected: all checks passed.
- [x] **Step 6:** Commit `docs: describe regional data`, then a code review and a pull request. The owner merges.
