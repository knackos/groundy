# Groundy 2b: Sun, Precipitation, Wind and Noise – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The address page also shows sun, precipitation, wind, rail noise and road noise at the point.

**Architecture:** A new, repeatable command loads DWD grids of the last ten complete years into PostgreSQL, where they are read by cell. Noise is asked at runtime from the nationwide service of the Umweltbundesamt (UBA). Both reach the page through two new methods of `LocationReader`; every tile loads and fails on its own.

**Tech Stack:** as in 2a. New dependency, only for the import: `h5wasm` 0.11.1 (NIST licence, free use, notice must be kept), because the wind files are NetCDF-4.

**Spec:** `docs/superpowers/specs/2026-12-27-groundy-part-2-design.md`

## Result of the source check (2026-12-27)

**Current data instead of old data [Decided]; the last ten complete years [Call]:** the ready-made long-term grids (sun and precipitation 1991–2020, wind 1981–2000) are too old. All three values are instead the mean of the **last ten complete years, now 2016–2025**, calculated from yearly and hourly data of the DWD. Below `https://opendata.dwd.de/climate_environment/CDC/grids_germany/`:

| | Files | Published | Unit |
|---|---|---|---|
| Sun | `annual/radiation_global/grids_germany_annual_radiation_global_<YYYY>.zip` | mid-January | kWh/m² |
| Precipitation | `annual/precipitation/grids_germany_annual_precipitation_<YYYY>17.asc.gz` | early January | mm |
| Wind, 10 m | `hourly/hostrada/wind_speed/sfcWind_1hr_HOSTRADA-v1-0_BE_gn_<YYYYMM>0100-<YYYYMMDD>23.nc`, one per month | about the 25th of the next month | 0.1 m/s, hourly |

- **Why ten years and not one:** single years swing widely. Munich had 1,173 mm in 2024 and 755 mm in 2025; the average for Germany lay between 586 and 958 mm.
- The change matters: sun is 1,145 kWh/m² for 2016–2025 against 1,086 for 1991–2020, precipitation 759 against 791 mm.
- Sun and precipitation: text grids of 654 × 866 cells of 1 km, EPSG:31467, rows from north to south, missing `-999`. The two have different corners, and the sun file has text before its header.
- Wind (HOSTRADA): 720 × 938 cells of 1 km, EPSG:3034, rows from **south to north**, first cell centre 3670500 / 2242500, missing `-9999`, variable `sfcWind`, one chunk per hour. The DWD names an effective resolution of about 3 km. Licence GeoNutzV, stated in its description; the other DWD data is CC BY 4.0.
- Size of the wind files: about 200 MB per month, so 120 files and 23 GB for the first run. A month took about 7 s to load and a few seconds to calculate. Later runs only need the new year.
- Tested with all of 2025: average for Germany 3.14 m/s, Munich 2.29, Berlin 3.05. The old map had 3.43, 1.7 and 2.6. Method and resolution differ, so this must not be shown as a change in the wind.
- With four parallel downloads, two of twelve months failed once and worked when repeated. An incomplete year must never be used.
- **Gaps in the wind grid:** 0.6 % of the land cells, mostly on the coast. The centre of Kiel and Norderney have no value, but the next cell is 0.7 km away. Helgoland has none nearby.
- Both conversions of Task 1 were calculated with the `proj4` library.

**Noise (UBA)**, `https://datahub.uba.de/server/rest/services/VeLa/LK/MapServer/<layer>/query`, data as of 11/2026. This is the newest there is: official noise maps are renewed every five years, last due on 30 June 2022, so the next round is due in 2027. The service leaves its measuring dates empty.

- All eight layers answer, rail and night included. POST works, so the point is not in a URL.
- Categories, the same in all layers: `Lden5559`, `Lden6064`, `Lden6569`, `Lden7074`, `LdenGreaterThan75`; `Lnight5054`, `Lnight5559`, `Lnight6064`, `Lnight6569`, `LnightGreaterThan70`.
- **Slow at times:** one layer took 0.1 to 20 s. One combined `identify` request is no faster (18.7 s, and one timeout after 20 s) and would lose everything at once. So: one request per layer.
- **Gaps are real:** at Munich main station no layer has a value, although all bands occur within 1 km.
- **Licence: not stated by the service.** The federal regulation GeoNutzV allows free use, also commercial, of geodata of federal authorities, with attribution. According to a search result, the catalogue entry of UBA's older noise service refers to it; the entry itself could not be opened. This is good enough for building. **Before publication the owner should have UBA confirm it by e-mail.**

## Global Constraints

- `./nextjs-guardrails/bin/verify full` must pass. No change to guardrails, `.github/`, `lefthook.yml`, or any ESLint, Prettier, TypeScript, Vitest or Playwright configuration without the owner's approval. No test is deleted, skipped or weakened.
- `src/domain`, `src/sources`, `src/location` and `src/db` import nothing from `next` or `react`. Pages and components never import from `src/location`, `src/db` or `src/import`.
- Code, commits and docs in English. Interface texts in German, only in `web/messages/de.json`.
- Nothing location-related goes to disk, database or the app's logs. Errors carry a source name and a reason, never a URL or coordinates.
- No judgement of good or bad, no overall grade, no traffic light.
- "nicht kartiert" and "nicht verfügbar" are never mixed up. An unknown noise category is an error, never a guess.
- The browser still contacts only the map host.
- No live requests in tests or CI. Requests to outside services send `User-Agent: location-lookup/1.0` and nothing personal.

## Review Focus

- One of the two noise layers fails, the other has a band → "nicht verfügbar", not the band. (Task 4)
- The service answers status 200 with an `error` object → "nicht verfügbar", never "nicht kartiert". (Task 3)
- The noise service takes 25 s → the rest of the page is long usable, and without JavaScript the page does not wait for it. (Tasks 4 and 5)
- A point on the coast without a wind value → the next cell within 1.5 km is used and the page says so; farther away the tile says that there is no value. (Tasks 2 and 5)
- A month or a year is missing or damaged → no average over fewer years or months, the old values stay. (Task 2)
- The climate command was never run → the climate tiles say "nicht verfügbar". (Tasks 2 and 5)

## File structure

| File | Responsibility |
|---|---|
| `web/src/domain/projection.ts` | From latitude and longitude to the coordinates of the grids |
| `web/src/domain/grid.ts` | The cell of a point, the mean of several years |
| `web/src/domain/noise.ts` | Bands, the higher of two, the result of two layers |
| `web/src/sources/dwd-grid.ts` | Sun and precipitation: addresses, unpacking, reading, checking |
| `web/src/sources/dwd-wind.ts` | Wind: addresses, reading a month, the mean of a year |
| `web/src/sources/uba-noise.ts` | Noise: request and answer |
| `db/migrations/V003__climate.sql` | Tables for the grids |
| `web/src/db/climate-store.ts` | Writing the grids, reading a cell |
| `web/src/import/run-climate.ts` | The command |
| `web/src/components/environment-tiles.tsx` | The five tiles |

---

### Task 1: From a point to a grid cell

**Files:**
- Create: `web/src/domain/projection.ts`, `web/src/domain/grid.ts`
- Test: `web/src/domain/projection.test.ts`, `web/src/domain/grid.test.ts`

**Interfaces – consumes:** `LatLon`. **Produces:**

```ts
// projection.ts
type GridPoint = { x: number; y: number };
type Projection = "gk3" | "lcc";                    // EPSG:31467, EPSG:3034
project(point: LatLon, projection: Projection): GridPoint

// grid.ts
type GridShape = { projection: Projection; columns: number; rows: number; x: number; y: number; cellSize: number };  // x, y: lower left corner
type Grid = GridShape & { values: (number | null)[][] };   // first row is the northernmost
cellOf(shape: GridShape, at: GridPoint): { row: number; column: number } | null   // from 0; null outside
cellsNear(shape: GridShape, at: GridPoint, metres: number): { row: number; column: number; metres: number }[]  // by distance to the centre
meanOf(years: Grid[]): Grid      // null where any year has no value; throws if the shapes differ
averageOf(grid: Grid): number    // of all cells with a value
```

**Decisions:**
- `gk3`: WGS 84 to Bessel with the inverse of the position vector transformation x 598.1, y 73.7, z 418.2 m; rotations 0.202, 0.045, −2.455 seconds; scale 6.7 ppm. Bessel: a 6377397.155, 1/f 299.1528128. Then transverse Mercator: central meridian 9°, scale 1, false easting 3,500,000. The height is taken as 0.
- `lcc`: Lambert conformal conic on GRS 80, parallels 35° and 65°, origin 52° N 10° E, false easting 4,000,000, false northing 2,800,000. WGS 84 counts as ETRS89; the difference is below one metre.

- [ ] **Step 1:** Write the tests, each within 1 m of the values from `proj4`:

| | Point | `gk3` | `lcc` |
|---|---|---|---|
| Munich | 48.1402, 11.56 | 3690592.4, 5336749.0 | 4112222.1, 2386502.9 |
| Berlin | 52.5186, 13.3762 | 3797060.5, 5829620.4 | 4221322.0, 2860796.4 |
| Kiel | 54.3233, 10.1394 | 3574205.6, 6022061.6 | 4008775.1, 3049904.3 |
| Aachen | 50.775, 6.08 | 3294124.4, 5630680.8 | 3733126.9, 2675468.9 |
| Görlitz | 51.15, 14.98 | 3918338.4, 5685363.9 | 4336227.3, 2720006.5 |

  `cellOf` for Munich: precipitation shape (654 × 866, corner 3280414.711633467 / 5237500.62890625, 1000 m) → row 766, column 410; wind shape (720 × 938, corner 3670000 / 2242000, 1000 m) → row 793, column 442. One metre outside each of the four edges → `null`. `cellsNear` starts with the own cell and leaves out cells beyond the distance. `meanOf` of 1, 2 and 6 is 3, and `null` as soon as one year is `null`.
- [ ] **Step 2:** Run `pnpm vitest run src/domain/projection.test.ts src/domain/grid.test.ts` in `web`. Expected: FAIL, modules not found.
- [ ] **Step 3:** Implement. **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** Commit `feat: find the grid cell of a point`.

---

### Task 2: Load and read the climate of the last ten years

**Files:**
- Create: `db/migrations/V003__climate.sql`, `web/src/sources/dwd-grid.ts`, `web/src/sources/dwd-wind.ts`, `web/src/db/climate-store.ts`, `web/src/import/run-climate.ts`, `web/test/fixtures/climate/wind-month.nc`
- Modify: `web/src/import/cli.ts`, `web/package.json`, `pnpm-lock.yaml`, `compose.yaml`
- Test: `web/src/sources/dwd-grid.test.ts`, `web/src/sources/dwd-wind.test.ts`, `web/src/db/climate-store.test.ts`, `web/src/import/run-climate.test.ts`

**Interfaces – consumes:** Task 1, `unzip`, `download`, `withImportLock`, `startTestDatabase`. **Produces:**

```ts
// dwd-grid.ts
const CLIMATE_KEYS = ["sun", "precipitation", "wind"] as const;
type ClimateKey = (typeof CLIMATE_KEYS)[number];
gridUrl(key: "sun" | "precipitation", year: number): string
parseClimateGrid(body: Uint8Array, key: "sun" | "precipitation"): Grid      // throws SourceFormatError

// dwd-wind.ts
windUrl(year: number, month: number): string
type WindMonth = { hours: number; shape: GridShape; sums: (number | null)[][] };   // sums in 0.1 m/s
readWindMonth(path: string, year: number, month: number): Promise<WindMonth>
yearOfWind(months: WindMonth[]): Grid                                       // throws unless there are 12

// climate-store.ts: whole numbers are stored; sun 1 kWh/m², precipitation 1 mm, wind 0.01 m/s
storedYears(client: PoolClient, key: ClimateKey): Promise<number[]>
saveYear(client: PoolClient, key: ClimateKey, year: number, grid: Grid): Promise<void>
publish(client: PoolClient, years: { from: number; to: number }): Promise<void>
readClimate(pool: Pool, point: LatLon): Promise<Climate>

// read/location-reader.ts
type ClimateValue = {
  value: number | null; average: number; from: number; to: number;
  metresAway?: number;   // set if the value is that of a neighbouring cell
};
type Climate = Partial<Record<"sun" | "precipitation" | "wind", ClimateValue>>;   // a missing key: not loaded

// run-climate.ts
runClimate(deps: { pool: Pool; fetch: typeof fetch; now: () => Date; retryDelayMs?: number }): Promise<{ from: number; to: number; loaded: string[] }>
```

**Decisions:**
- **Period:** the ten years up to the newest one that all three sources have. The run tries the last calendar year; if one of its files answers 404, it takes the year before. All three tiles therefore always show the same period, and a run at the end of January moves it on by itself.
- **Storage:** `market.climate_grid` (key, shape, projection), `market.climate_year` (key, year, row number, `cells smallint[]`) and `market.climate_mean` (key, row number, `cells smallint[]`) with `market.climate_period` (from, to and the average per key). Yearly grids are kept so that the next run loads only the new year. The migration adds the source `dwd`: `Deutscher Wetterdienst`, `https://www.dwd.de/`, licence `CC BY 4.0; HOSTRADA: GeoNutzV`, attribution `Quelle: Deutscher Wetterdienst, Climate Data Center`. `groundy_read` may read all of it through the existing default privileges; the test proves it.
- Every finished year is saved at once, so an interrupted first run continues where it stopped. `publish` replaces the means in one transaction, and only if all ten years of all three keys are there. Years before the period are then deleted.
- Wind: two downloads at a time, each into a temporary file that is deleted again, also after an error; time limit 120 s, three attempts. The hours are read a day at a time. The number of hours must be that of the month, and a cell is `null` for the year if any hour is missing. The mean of a year weights months by their hours.
- Rows of the wind files are turned round, so that every `Grid` starts in the north.
- Refused: a missing header field, a wrong number of rows or columns, too few cells (340,000 for sun and precipitation, 330,000 for wind) or a value out of range (700–1600, 150–5000, 0.2–20 m/s).
- `readClimate` takes the own cell. If it has no value, the nearest cell with one whose centre is within 1.5 km counts, with `metresAway` rounded to 100. Otherwise `value: null`.
- Command `climate` in `cli.ts` with usage text and one line of progress per year; script `market:climate`; service `climate` in `compose.yaml`, like `regions`.

- [ ] **Step 1:** Write `dwd-grid.test.ts` with small files built in the test (`zipSync`, `gzipSync` of `fflate`; the expected size and number of cells are parameters with defaults): text header and CRLF; `-999` becomes `null`; `1200.72` becomes 1201; each refused case and an HTML page throw `SourceFormatError`. The addresses for 2025 equal the pattern above.
- [ ] **Step 2:** Create `wind-month.nc` with `h5wasm`: 4 × 3 cells, 672 hours, one cell always missing, one cell missing for a single hour. Write `dwd-wind.test.ts`: `windUrl(2024, 2)` ends in `2024020100-2024022923.nc`; the northern row comes first; both cells with gaps are `null` in the year; a month with 28 and one with 31 days are weighted by hours; 11 months, a wrong number of hours and a text file throw.
- [ ] **Step 3:** Write `climate-store.test.ts` against the test database: write as owner, read as `groundy_read`; a known cell; a missing cell with a neighbour gives the neighbour's value and `metresAway`; far outside gives `null`; empty tables give `{}`; `publish` with nine years throws and leaves the old means.
- [ ] **Step 4:** Write `run-climate.test.ts`: ten years are loaded and published; a second run downloads nothing; one year later it downloads one year and the period moves on; 404 for the newest year takes the ten years before; a failing month ends the run with an error, keeps the finished years and the published means; no temporary file is left.
- [ ] **Step 5:** Run the four files, in one call. Expected: FAIL. **Step 6:** `pnpm --dir web add h5wasm@0.11.1`, then implement. **Step 7:** Run again. Expected: PASS.
- [ ] **Step 8:** Run `docker compose up -d --wait db`, `pnpm db:migrate` and, in the background, `pnpm market:climate` with the real files. Meanwhile go on with Task 3. Expected: period 2016–2025, averages 1145 kWh/m² and 759 mm (each ± 1), and these cells:

| Point | Sun | Precipitation |
|---|---|---|
| 48.1402, 11.56 (Munich) | 1256 | 960 |
| 52.5186, 13.3762 (Berlin) | 1131 | 543 |
| 54.3233, 10.1394 (Kiel) | 1074 | 758 |

  Wind for the single year 2025: Munich 2.29, Berlin 3.05, average 3.14 (each ± 0.01). Kiel has a value with `metresAway: 700`. The ten-year means of wind have not been calculated before; they must lie within 15 % of 2025, otherwise look for the reason first.
- [ ] **Step 9:** Commit `feat: load the climate of the last ten years`.

---

### Task 3: Noise bands

**Files:**
- Create: `web/src/domain/noise.ts`, `web/src/sources/uba-noise.ts`, `web/test/fixtures/location/noise-*.json`
- Test: `web/src/domain/noise.test.ts`, `web/src/sources/uba-noise.test.ts`

**Interfaces – consumes:** `LatLon`, `SourceFormatError`. **Produces:**

```ts
// noise.ts
type NoiseBand = { from: number; to: number | null };   // to null: "from" and above
type NoiseLevel = NoiseBand | "unmapped" | "unavailable";
type NoiseKind = "rail" | "road";
type Noise = { day: NoiseLevel; night: NoiseLevel };    // day: LDEN, 24 hours; night: LNight
higher(bands: NoiseBand[]): NoiseBand | null
combine(layers: (NoiseBand | null | "failed")[]): NoiseLevel   // any "failed" → "unavailable"; no band → "unmapped"

// uba-noise.ts
type NoisePeriod = "day" | "night";
const NOISE_LAYERS: Record<NoiseKind, Record<NoisePeriod, [number, number]>>;
// road: day [4110, 4210], night [4120, 4220]; rail: day [5110, 5210], night [5120, 5220]
noiseRequest(point: LatLon): URLSearchParams
parseNoise(body: string, period: NoisePeriod): NoiseBand | null
```

**Decisions:**
- Request fields: `geometry=<lon>,<lat>` with 6 decimals, `geometryType=esriGeometryPoint`, `inSR=4326`, `spatialRel=esriSpatialRelIntersects`, `outFields=category`, `returnGeometry=false`, `f=json`.
- `Lden5559` → 55 to 59; `LdenGreaterThan75` → 75, `null`. Exactly the ten categories above are known. A night category in a day layer, or any other text, throws. Several areas in one layer: the higher band counts.
- An answer without a `features` list, with an `error`, or an HTML page throws.

- [ ] **Step 1:** Record the answers of all eight layers as one file per place, `{ "4110": <answer>, … }`: `noise-munich.json` (48.1402, 11.56: nothing mapped), `noise-leopoldstrasse.json` (48.1578, 11.5853: 4110 and 4210 `Lden6064`), `noise-berlin.json` (52.5186, 13.3762: road by day 4210 `Lden5559`, rail not mapped). One request at a time. In the Berlin file replace layer 4220 by `{"error":{"code":500,"message":"Error performing query operation"}}`, so that tests have a failure.
- [ ] **Step 2:** Write the tests: every category to its band; 55–59 and 65–69 give 65–69; 70–74 and 75+ give 75+; `combine([band, "failed"])` and `combine([null, "failed"])` are `"unavailable"`; `combine([null, null])` is `"unmapped"`; `parseNoise` gives `null` for `features: []` and throws for `Lden4049`, `Lnight5054` as day, `{}`, the error object and an HTML page.
- [ ] **Step 3:** Run both files. Expected: FAIL. **Step 4:** Implement. **Step 5:** Run again. Expected: PASS.
- [ ] **Step 6:** Commit `feat: understand official noise maps`.

---

### Task 4: Climate and noise in the LocationReader

**Files:**
- Modify: `web/src/read/location-reader.ts`, `web/src/read/index.ts`, `web/src/read/recorded-location-reader.ts`, `web/src/location/request.ts`, `web/src/location/live-location-reader.ts`, `web/src/app/load-location.ts`, `.env.example`, `compose.yaml`
- Create: `web/test/fixtures/location/climate.json`
- Test: `request.test.ts`, `live-location-reader.test.ts`

**Interfaces – consumes:** Tasks 2 and 3. **Produces:**

```ts
// LocationReader, new methods
getClimate(point: LatLon): Promise<Climate>;
/** Never rejects because of single layers: each period has its own state. */
getNoise(point: LatLon, kind: NoiseKind): Promise<Noise>;

// LiveLocationReader, new options
noiseUrl: string;
readClimate: (point: LatLon) => Promise<Climate>;

// createRequester, new option
retryLate?: boolean;   // default true; false: no second attempt after a time-out

// load-location.ts
loadClimate(at: LatLon): Promise<Climate>                                        // {} if it fails
loadNoise(at: LatLon, kind: NoiseKind, withinMs?: number): Promise<Noise>        // too late or failed: both "unavailable"
```

**Decisions:**
- Requester for noise: source `uba`, 25 s per attempt, `retryLate: false`, 2 requests per second, 8,000 per day (1,000 pages), at most 24 waiting, answers up to 1 MB. Other failures are repeated once, as before.
- `remember` holds each layer and point on its own, so a reload asks only for layers that failed.
- `NOISE_URL`, default `https://datahub.uba.de/server/rest/services/VeLa/LK/MapServer`, in `.env.example` and `compose.yaml`; empty means the default.
- The database pool in `read/index.ts` moves into a function shared by both readers. A missing `DATABASE_READ_URL` makes only `getClimate` fail, not addresses and facilities.
- Failures are logged through `logFailure`, once per layer, without coordinates.
- Recorded reader: noise from the three files for the same points as the surroundings; all other points throw. `climate.json` holds what `readClimate` gave after Task 2 for Munich, `48.1578, 11.5853` (sun 1256, precipitation 940) and Berlin, and for the North Sea `null` for sun and precipitation; all other points give `{}`.

- [ ] **Step 1:** Write the tests with a fake `fetch`: `getNoise` for road asks exactly layers 4110, 4120, 4210, 4220 by POST and no URL contains `48.1`; layer 4210 fails with 500 twice → day `"unavailable"`, night still has its band; the same point again asks only for 4210; an answer that never comes ends after 25 s with one attempt; `getClimate` failing leaves `getFacilities` working; no error message contains a coordinate. `loadNoise` with `withinMs: 50` and a slow reader gives both `"unavailable"`.
- [ ] **Step 2:** Run `pnpm vitest run src/location src/app`. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run `pnpm vitest run`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: read climate and noise at a point`.

---

### Task 5: The tiles

**Files:**
- Create: `web/src/components/environment-tiles.tsx`
- Modify: `web/src/app/location/page.tsx`, `web/src/app/globals.css`, `web/messages/de.json`
- Test: `web/e2e/location.spec.ts`

**Interfaces – consumes:** `loadClimate`, `loadNoise`, `loadTownKey`, `Part`, `Unavailable`. **Produces:**

```ts
ClimateTile(props: { kind: ClimateKey; climate: ClimateValue | undefined })
NoiseTile(props: { kind: NoiseKind; noise: Noise })
```

**Decisions:**
- Section `Umwelt` after the facilities, with the existing `.tile` look. From 60rem the list and the tiles stand side by side as in layout A, below that one after the other. The tiles cannot be rearranged. Order: `Sonne`, `Niederschlag`, `Wind`, `Lärm Schiene`, `Lärm Straße`.
- The three climate tiles load together, each noise tile by itself. Without JavaScript the page waits at most 8 s for noise (`withinMs`).
- Outside Germany (`loadTownKey` gives `null`) the section says only `Dieser Punkt liegt außerhalb Deutschlands.` If the town is unavailable, the tiles are shown.
- Climate texts:
  - `1.256 kWh/m² im Jahr`, `960 mm im Jahr`, `2,3 m/s im Mittel, 10 m über dem Boden`
  - `Durchschnitt in Deutschland: 1.145 kWh/m²` (for wind one decimal)
  - `Mittel der Jahre 2016–2025 für ein Feld von 1 km × 1 km, nicht für das einzelne Haus.` The years come from the data. Wind adds `Örtliche Unterschiede unter etwa 3 km sind nicht erfasst.`
  - value of a neighbouring cell: `Wert des nächsten Feldes, etwa 700 m entfernt.`
  - no value: `Für diesen Punkt liegt kein Wert vor.` Not loaded: `Daten derzeit nicht verfügbar`
  - `Quelle: Deutscher Wetterdienst (CC BY 4.0). Mittelwerte: eigene Berechnung.`, for wind `(GeoNutzV)`; linked to the DWD and the licence
- Noise texts, one line each for `Ganzer Tag (LDEN)` and `Nacht (LNight)`: `60–64 dB`, `ab 75 dB`, `nicht kartiert` or `nicht verfügbar`.
  - If a line is `nicht kartiert`: `Nicht kartiert heißt nicht leise: Die amtlichen Karten beginnen bei 55 dB, nachts bei 50 dB, und erfassen nur Hauptstrecken und Ballungsräume.` For roads `Hauptverkehrsstraßen` instead of `Hauptstrecken`.
  - `Die amtlichen Karten werden alle fünf Jahre erneuert, zuletzt 2022. Datenstand: November 2026.`
  - `Quelle: Umweltbundesamt, Lärmkartierung nach EU-Umgebungslärmrichtlinie`, linked to `https://www.umweltbundesamt.de/themen/laerm/umgebungslaermrichtlinie/laermkarten`
- States are given as text, never by colour alone. No comparison words such as "laut" or "ruhig".

- [ ] **Step 1:** Write the browser tests. Leopoldstraße 50: five tiles in order, sun `1.256`, all three climate tiles with `2016–2025`, road noise by day `60–64 dB`. Point 48.1402, 11.56: both noise tiles `nicht kartiert` with the explanation. Berlin: road noise at night `nicht verfügbar`, by day still a band; rail `nicht kartiert`. Point without a recording: `nicht verfügbar` in the noise tiles, no `nicht kartiert` anywhere, heading intact. North Sea point: the sentence about Germany and no tile. Also: complete without JavaScript, no sideways scrolling at 320 px. Existing tests stay unchanged.
- [ ] **Step 2:** Run `pnpm exec playwright test location`. Expected: the new tests FAIL. **Step 3:** Implement. **Step 4:** Run `location`, `map` and `security`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: show sun, precipitation, wind and noise`.

---

### Task 6: Acceptance

**Files:** Modify `README.md` and the spec (addendum after 2b, answers to section 11).

- [ ] **Step 1:** README: command `climate` in both start sequences and under Import (once a year at the end of January; the first run loads about 23 GB, later ones about 2.5 GB); noise service, `NOISE_URL`, its limits and that it sees the point but not the visitor; both sources. Under the notes for publication: have UBA confirm the licence.
- [ ] **Step 2:** Spec addendum: ten current years instead of the long-term grids, the new source for wind and its gaps on the coast, one request per layer and why, time limits, state of the licence.
- [ ] **Step 3:** Rebuild and start the containers, run `migrate` and `climate`. `compose.phone.yaml` may be used but is not committed.
- [ ] **Step 4:** With the live services, look at one public address in each of the 16 states: road noise shows a band next to a main road in every state. Among them one place at a main railway (Bamberg, 49.9010, 10.8990: rail `ab 75 dB` by day, `ab 70 dB` at night). At most one page at a time. Note how often `nicht verfügbar` appears; if in more than one of ten pages, stop and ask the owner before going on. Light and dark, at 390 px and at desktop width.
- [ ] **Step 5:** Set `NOISE_URL=http://127.0.0.1:9/` once: only the noise tiles say `nicht verfügbar`. Reset it.
- [ ] **Step 6:** Search the container's log and the database for the coordinates of Step 4. Expected: none.
- [ ] **Step 7:** Run `./nextjs-guardrails/bin/verify full`. Expected: all checks passed.
- [ ] **Step 8:** Commit `docs: describe climate and noise`, then a code review and a pull request. The owner merges.
