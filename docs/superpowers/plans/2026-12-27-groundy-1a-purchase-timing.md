# Groundy 1a: Purchase Timing Germany – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A public website that runs locally shows the purchase timing curve for Germany, financial and economic tiles, and trend tools from its own database, which can be updated daily.

**Architecture:** An import command fetches series through adapters, checks them and writes them to PostgreSQL. Pure domain functions calculate index and classification. The Next.js user interface reads only through the interface `MarketReader`, behind which a separate backend can stand later.

**Tech Stack:** Next.js 16.5.3, React 19, TypeScript 6.0.3, pnpm 12.31.0, Node 24.24.0, PostgreSQL 18, `pg`, `zod`, `echarts` 6, `next-intl` 4, Vitest, `@testcontainers/postgresql`, Playwright 1.66.1.

**Spec:** `docs/superpowers/specs/2026-12-27-groundy-part-1-design.md`

> **Status (2026-12-27):** implemented. Translated from German afterwards; quoted interface texts stay in German, because that is the language of the interface.
>
> **Removed afterwards at the client's request:** the scenario calculator. Its parts are marked **[Removed]** below and no longer exist in the code: `applyScenario`, `scenario-form`, their tests and texts.

## Splitting the spec

- **1a (this plan):** everything at the level of Germany. A usable product in itself.
- **1b (a separate plan afterwards):** place search, federal state, Kreis (district), Gemeinde (municipality), Kreistyp curve, unemployment rate, population, age structure, businesses, insolvencies. Starts with settling the regional sources. The data model from Task 4 is designed for it.
- **Publication:** after the hosting decision, including backups, request limits, Impressum and privacy policy.

## Result of the source check (2026-12-27)

All series were retrieved without credentials. Eurostat replaces GENESIS for price index, income, population and GDP; the prices there match the Destatis values. The curve therefore starts in **2005-Q1**, not 2003.

| `indicator` | Retrieval | Selection | Start |
|---|---|---|---|
| `deposit_rate` | ECB `https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.DFR.LEV?format=csvdata` | last daily value per month | 1999-01 |
| `mortgage_rate` | Bundesbank `https://api.statistiken.bundesbank.de/rest/data/BBIM1/M.DE.B.A2C.A.R.A.2250.EUR.N?format=csv&lang=de` | all | 2003-01 |
| `pfandbrief_yield` | Bundesbank `.../rest/data/BBSIS/M.I.UMR.RD.EUR.MFISX.B.X100.A.R.A.A._Z._Z.A?format=csv&lang=de` | all | 1955-08 |
| `cpi` | Bundesbank `.../rest/data/BBDP1/M.DE.N.VPI.C.A00000.I20.A?format=csv&lang=de` | all (2020 = 100) | 1991-01 |
| `house_price_index` | Eurostat `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hpi_q?geo=DE&purchase=TOTAL&format=JSON` | `unit=I25_Q` | 2005-Q1 |
| `disposable_income` | Eurostat `.../data/nasq_10_nf_tr?geo=DE&na_item=B6G&sector=S14_S15&direct=RECV&format=JSON` | `unit=CP_MEUR`, `s_adj=NSA` | 1999-Q1 |
| `population` | Eurostat `.../data/namq_10_pe?geo=DE&na_item=POP_NC&format=JSON` | `unit=THS_PER`, `s_adj=NSA` | 1991-Q1 |
| `gdp_growth` | Eurostat `.../data/namq_10_gdp?geo=DE&na_item=B1GQ&unit=CLV_PCH_SM&format=JSON` | `s_adj=SCA` | 1992-Q1 |

Calculated: `affordability_index` (Task 2) and `inflation` (change of `cpi` against the same month of the previous year in %).

Recorded answers are in `docs/superpowers/plans/fixtures/`. **All check values in this plan apply to these files**, not to live data, because statistical offices revise values.

## Global Constraints

- TypeScript 6.0.x, no newer major version (guardrails). `./nextjs-guardrails/bin/verify` must pass.
- Once created, change the guardrails configuration, `.github/`, `lefthook.yml`, and the ESLint, Prettier, Vitest and Playwright configuration only after asking.
- `src/domain`, `src/sources`, `src/import` and `src/db` import nothing from `next` or `react`. Pages and components never import from `src/db`, `src/import` or `pg`.
- Schema changes only as SQL files `db/migrations/V###__name.sql` (Flyway naming scheme). No triggers, no stored procedures. Market data in the schema `market`.
- All texts of the user interface are in `web/messages/de.json`. Numbers and dates in the format `de-DE`.
- No judgement as good or bad, no recommendation to buy. **[Removed]** Scenarios carry "Rechenbeispiel, keine Prognose".
- Every value shows region, source and date of the data.
- No third-party scripts or externally loaded fonts. No live retrievals in tests.
- The repository is public. No secrets, not even in tests, examples or the history. `.env.example` contains only placeholders.

## Review Focus

1. A source suddenly delivers only part of the history: reject the delivery, keep the old state (Task 5).
2. The current quarter has only one or two monthly rates so far: calculate no index point (Task 2).
3. Empty or non-numeric values in a source: treat as a gap, never as 0 (Task 3).
4. **[Removed]** A scenario pushes the rate to or below 0: limit it to 0, no `NaN` (Task 2).
5. The stored tile layout is broken or contains unknown tiles: show the default, do not crash (Task 8).

## File structure

```
compose.yaml                      local PostgreSQL, creates the role groundy_read
db/init/01-roles.sql              roles for the local database
db/migrations/V001__market.sql    schema, tables, view, read permissions
web/src/domain/                   types, affordability, inflation, classify, trend, period
web/src/sources/                  bundesbank, ecb, eurostat, catalogue
web/src/db/                       migrate, series-store, postgres-reader
web/src/import/                   run-import, notifier, cli
web/src/read/                     market-reader (interface), fixture-reader, index (selection)
web/src/app/                      pages
web/src/components/               tile, chart, tile selection
web/test/fixtures/                copy of the recorded answers
web/e2e/                          Playwright
```

---

### Task 1: Application with guardrails

**Precondition:** The first commit with skills and `docs/` is on `main`. Work on a feature branch.

**Files:**
- Create: `web/` (create-next-app), `web/messages/de.json`, `web/src/i18n/request.ts`, `web/src/app/layout.tsx`, `web/src/app/page.tsx`
- Generated by init: `nextjs-guardrails.json`, `lefthook.yml`, `CLAUDE.md`, `.github/workflows/verify-nextjs.yml`
- Test: `web/src/i18n/messages.test.ts`

**Interfaces:**
- Produces: app in `web/`, alias `@/*` to `web/src/*`, `next-intl` without a language path and with the fixed locale `de`.

- [ ] **Step 1:** Create the app: `pnpm create next-app@16.5.3 web --ts --app --src-dir --eslint --no-tailwind --import-alias "@/*" --use-pnpm`, remove the `.git` created inside it, pin TypeScript to `6.0.3`.
- [ ] **Step 2:** Run `./nextjs-guardrails/bin/init --app web`. Expected: configuration and hook written.
- [ ] **Step 3:** Write the test: `messages.test.ts` checks `messages.app.title === "Groundy"` and `messages.disclaimer === "Keine Anlage- oder Kaufberatung."`. Run it, expected FAIL.
- [ ] **Step 4:** Set up `next-intl`, add the texts. Layout with `lang="de"`, system font, title, and the notice in the footer. Remove placeholder content and `next/font/google`.
- [ ] **Step 5:** Run `./nextjs-guardrails/bin/verify`, expected: all checks passed, `e2e` skipped.
- [ ] **Step 6:** Commit `feat: add Next.js app with guardrails`.

**GitHub protection:** As soon as the workflow is on `main`, ask the client to run `./nextjs-guardrails/bin/protect` (GitHub CLI, admin rights). This turns on CodeQL, secret scanning, push protection, Dependabot alerts and merge protection. Do not run it yourself.

**Note on CI:** The workflow loads all submodules. `.agent-skills` uses an SSH address. If the repository `agent-skills` is private, the checkout fails. In that case ask the client before changing `.github/`.

---

### Task 2: Domain logic

**Files:**
- Create: `web/src/domain/{types,period,affordability,inflation,classify,trend}.ts`
- Create: `web/test/fixtures/` (copy from `docs/superpowers/plans/fixtures/`)
- Test: a `*.test.ts` next to each file

**Interfaces – Produces:**
```ts
type Frequency = "month" | "quarter" | "year";
type Point = { period: string; value: number; provisional: boolean }; // period = first day, "2026-04-01"
// Series are always sorted by period in ascending order.
annuityFactor(ratePercent: number): number
buildAffordabilityIndex(input: { housePrices: Point[]; mortgageRates: Point[]; income: Point[]; population: Point[] }): Point[]
cheapPeriods(index: Point[]): Set<string>
applyScenario(input: { index: number; ratePercent: number; rateDelta: number; priceDeltaPercent: number }): number // [Removed]
yearOverYear(points: Point[]): Point[]
classify(points: Point[], frequency: Frequency, flatThreshold: number): { shareLower: number; trend: "up" | "down" | "flat" } | null
shareLower(points: Point[]): number
linearTrend(points: Point[]): { start: number; end: number }
movingAverage(points: Point[], window: number): Point[]
```

**Rules:**
- `annuityFactor`: `m / (1 - (1+m)^-360)` with `m = ratePercent / 1200`; at a rate ≤ 0: `1/360`.
- Index per quarter: `price index * annuityFactor(mean of the three monthly rates) / (sum of income over the last four quarters / population)`, then average of all quarters = 100. A quarter is created only if all inputs are complete. `provisional` as soon as one input is provisional.
- `cheapPeriods`: the `floor(n * 0.2)` lowest quarters.
- **[Removed]** `applyScenario`: `index * (1 + priceDeltaPercent/100) * annuityFactor(max(0, rate + rateDelta)) / annuityFactor(rate)`.
- `shareLower`: share of the **other** values that are lower than the last one (denominator `n - 1`).
- `classify`: `shareLower` over the last 10 years; `null` with less than 5 years of coverage. Trend: regression slope over the last 12 months, 4 quarters or 5 years, multiplied by (count − 1). An absolute value below `flatThreshold` is `flat`.
- `linearTrend`: regression by position, returns the values at the first and last point.

- [ ] **Step 1:** Write the tests (the two `applyScenario` lines are **[Removed]**):
```ts
expect(400_000 * annuityFactor(1.2)).toBeCloseTo(1324, 0);
expect(400_000 * annuityFactor(3.8)).toBeCloseTo(1864, 0);
expect(annuityFactor(0)).toBeCloseTo(1 / 360, 10);
expect(applyScenario({ index: 106.87, ratePercent: 11.72 / 3, rateDelta: 1, priceDeltaPercent: -5 })).toBeCloseTo(114.23, 1);
expect(applyScenario({ index: 100, ratePercent: 1, rateDelta: -3, priceDeltaPercent: 0 })).toBeCloseTo(100 * (1 / 360) / annuityFactor(1), 6);
```
  Further cases: two instead of three monthly rates give no point; a gap in the income drops four quarters; a provisional input makes the point provisional; `shareLower` of `[1,2,3,2]` is `1/3`; `classify` returns `null` for 4 years; trend `flat` just below and `up` just above the threshold; empty lists do not throw.
- [ ] **Step 2:** Run `pnpm vitest run src/domain`, expected FAIL.
- [ ] **Step 3:** Implement the functions. `inflation.ts` contains `yearOverYear`, `trend.ts` contains `linearTrend` and `movingAverage`.
- [ ] **Step 4:** Run the tests, expected PASS.
- [ ] **Step 5:** Commit `feat: add affordability index and trend calculations`.

---

### Task 3: Source adapters and catalogue

**Files:**
- Create: `web/src/sources/{bundesbank,ecb,eurostat,catalogue}.ts`
- Test: `web/src/sources/{bundesbank,ecb,eurostat,catalogue}.test.ts`

**Interfaces:**
- Consumes: `Point`, `Frequency`, `buildAffordabilityIndex` from Task 2.
- Produces:
```ts
class SourceFormatError extends Error {}
parseBundesbankCsv(text: string): Point[]
parseEcbDailyCsv(text: string): Point[]                                  // last value per month
parseEurostatJson(body: unknown, select: Record<string, string>): Point[]
type SourceKey = "ecb" | "bundesbank" | "eurostat";
type SeriesDefinition = {
  indicator: IndicatorKey; source: SourceKey; url: string; externalKey: string; frequency: Frequency;
  unit: "percent" | "index" | "million_eur" | "thousand_persons"; min: number; max: number;
  staleAfterDays: number; parse: (body: string) => Point[];
};
const CATALOGUE: SeriesDefinition[];
type IndicatorKey  // the eight keys of the source table plus "inflation" and "affordability_index"
```

**Values of the catalogue:**

| indicator | min | max | staleAfterDays |
|---|---|---|---|
| `deposit_rate` | -2 | 20 | 70 |
| `mortgage_rate`, `pfandbrief_yield` | -2 | 20 | 120 |
| `cpi` | 10 | 1000 | 120 |
| `house_price_index` | 10 | 1000 | 300 |
| `disposable_income` | 100000 | 5000000 | 300 |
| `population` | 50000 | 120000 | 300 |
| `gdp_growth` | -30 | 30 | 240 |

`staleAfterDays` counts from the start of the period of the latest value. For calculated series it is 120 (`inflation`) and 300 (`affordability_index`).

**Format details:** Bundesbank CSV starts with a BOM, separator `;`, decimal comma, third column `Vorläufiger Wert` ("provisional value"); header and remark lines do not match `^\d{4}-\d{2};`. Eurostat: the position of a value follows from `id`, `size` and `category.index`, status `p` is provisional, a missing position is a gap. For Eurostat every dimension with more than one category, except `time`, must be in `select`, otherwise `SourceFormatError`.

- [ ] **Step 1:** Write tests against the fixtures:
```ts
expect(at(parseBundesbankCsv(rate), "2026-10-01")).toEqual({ period: "2026-10-01", value: 4.26, provisional: true });
expect(at(parseEurostatJson(hpi, { unit: "I25_Q" }), "2022-04-01").value).toBe(109.6);
expect(at(parseEurostatJson(gdp, { s_adj: "SCA" }), "2026-07-01").value).toBe(1.1);
expect(parseEcbDailyCsv(dfr).at(-1)).toMatchObject({ period: "2026-12-01", value: 2.75 });
// Acceptance of the core curve
expect(index).toHaveLength(86);
expect(at(index, "2015-01-01").value).toBeCloseTo(81.24, 1); // lowest value
expect(at(index, "2022-10-01").value).toBeCloseTo(121.46, 1); // highest value
expect(at(index, "2026-04-01").value).toBeCloseTo(106.87, 1);
expect(shareLower(index)).toBeCloseTo(58 / 85, 3);
```
  Further cases: the line `2026-11;.;` and an empty value create no point; an HTML error page, empty text and JSON without `value` throw `SourceFormatError`; a missing selection with several categories throws.
- [ ] **Step 2:** Run `pnpm vitest run src/sources`, expected FAIL.
- [ ] **Step 3:** Implement adapters and catalogue, check the Eurostat answer with `zod`.
- [ ] **Step 4:** Run the tests, expected PASS.
- [ ] **Step 5:** Commit `feat: add ECB, Bundesbank and Eurostat adapters`.

---

### Task 4: Database schema and storage

**Files:**
- Create: `compose.yaml`, `db/init/01-roles.sql`, `db/migrations/V001__market.sql`, `web/src/db/{migrate,series-store}.ts`, `web/test/postgres.ts`, `.env.example`
- Test: `web/src/db/series-store.test.ts`

**Interfaces:**
- Consumes: `Point`, `Frequency`, `IndicatorKey`, `SourceKey`.
- Produces:
```ts
migrate(pool: Pool, directory: string): Promise<string[]>   // applied versions, table public.schema_version
type SeriesRef = { indicator: IndicatorKey; regionKey: string; source: SourceKey | "groundy"; frequency: Frequency; variant?: string; externalKey?: string; formulaVersion?: number };
ensureSeries(client: PoolClient, ref: SeriesRef): Promise<string>
readLatest(client: PoolClient, seriesId: string): Promise<Point[]>
writePoints(client: PoolClient, seriesId: string, points: Point[], importRunId: string, recordedAt: Date): Promise<number> // number of new rows
startTestDatabase(): Promise<{ admin: Pool; reader: Pool; stop(): Promise<void> }>  // test/postgres.ts, Testcontainers
```

**Schema `market`** (spec section 8, binding). IDs are `bigint generated always as identity`, texts are `text` with a `check` for enumerations:
- `source(id, key unique, name, url, license, attribution)`
- `indicator(id, key unique, unit, decimals, flat_threshold numeric)`
- `region(id, official_key, level, name, parent_id, district_type, valid_from date, valid_to date null, unique(level, official_key, valid_from))`, levels `country|state|district|municipality|district_type`
- `region_postal_code(region_id, postal_code, primary key(region_id, postal_code))`
- `series(id, indicator_id, region_id, source_id, frequency, variant not null default '', external_key, kind 'sourced'|'derived', formula_version, unique(indicator_id, region_id, source_id, frequency, variant))`
- `import_run(id, source_id, started_at, finished_at, status 'running'|'succeeded'|'partial'|'failed', rows_written, error)`
- `observation(series_id, period date, value numeric, status 'final'|'provisional', recorded_at timestamptz, import_run_id, primary key(series_id, period, recorded_at))`
- View `latest_observation`: per series and period the row with the latest `recorded_at`.

**Master data in V001:** region `DE` ("Deutschland", `country`, valid from 1990-10-03). Sources `ecb`, `bundesbank`, `eurostat`, `groundy` ("Eigene Berechnung"). Before entering them, read the licence and the required attribution text on the pages of the three providers, also for commercial use. If a restriction stands in the way, stop and ask the client.

`flat_threshold`: rates and yields 0.1, `inflation` and `gdp_growth` 0.3, `house_price_index`, `cpi` and `affordability_index` 1.0, `disposable_income` 5000, `population` 50.

**Permissions:** role `groundy_read` with only `usage` on `market` and `select`. Locally and in tests the role is created by `01-roles.sql`, not by the migration.

- [ ] **Step 1:** Write the tests: running the migration twice returns `[]` the second time; `writePoints` with the same data returns `0`; a changed value returns `1`, `readLatest` returns the new value and the table holds both; a change only from `provisional` to `final` also creates a row; `reader` can read, `insert` fails with code `42501`.
- [ ] **Step 2:** Run `pnpm vitest run src/db`, expected FAIL.
- [ ] **Step 3:** Implement. PostgreSQL returns `numeric` and `date` as text: when reading, convert explicitly to `number` and `YYYY-MM-DD`, without a time zone. Compose binds only to `127.0.0.1:5432`.
- [ ] **Step 4:** Run the tests, expected PASS.
- [ ] **Step 5:** Commit `feat: add market schema and series store`.

---

### Task 5: Import

**Files:**
- Create: `web/src/import/{run-import,notifier,cli}.ts`
- Modify: `web/package.json` (scripts `db:migrate`, `market:import`, through `tsx`; `import` is a built-in pnpm command)
- Test: `web/src/import/run-import.test.ts`

**Interfaces:**
- Consumes: `CATALOGUE`, `SourceFormatError`, storage functions from Task 4, `buildAffordabilityIndex`, `yearOverYear`.
- Produces:
```ts
type Notifier = { sourceFailing(source: SourceKey, failures: number, error: string): Promise<void> };
runImport(deps: { pool: Pool; fetch: typeof fetch; now: () => Date; notifier: Notifier; catalogue?: SeriesDefinition[]; retryDelayMs?: number; only?: SourceKey }):
  Promise<{ source: SourceKey; status: "succeeded" | "partial" | "failed"; rowsWritten: number }[]>
```

**Rules:**
- Sources run independently. One transaction per series: all or nothing.
- Time limit 30 s, at most 3 attempts with the interval `retryDelayMs`, then double (default 1000). Retry on network errors, 429 and 5xx, not on other 4xx.
- Reject a series if: the format is invalid, a value is outside `min`/`max`, a period is in the future, or a stored period is missing from the delivery.
- Then calculate `inflation` and `affordability_index` from the stored series (source `groundy`, `formula_version` 1). If an input is missing, the old state stays.
- `sourceFailing` exactly on the third run in a row with a status other than `succeeded`. The local implementation writes to the log.
- An advisory lock prevents parallel runs.
- CLI: `pnpm market:import [--source ecb]`, reads `DATABASE_URL`, exit code 1 if a source is not `succeeded`.

- [ ] **Step 1:** Write tests with fixtures and a fake `fetch`: a full run stores 86 index values; a second run writes 0 rows; Eurostat answers 500, Bundesbank and ECB are still `succeeded`; a shortened history is rejected and the old state stays; a rate of `400` is rejected; 503, then 200 succeeds; 404 is attempted only once; notification on the third, not on the second or fourth failure.
- [ ] **Step 2:** Run `pnpm vitest run src/import`, expected FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests, expected PASS.
- [ ] **Step 5:** Run it once for real: `docker compose up -d --wait`, `pnpm db:migrate`, `pnpm market:import`. Expected: three sources `succeeded`, second run 0 new rows.
- [ ] **Step 6:** Commit `feat: add repeatable market data import`.

---

### Task 6: Read interface

**Files:**
- Create: `web/src/read/{market-reader,fixture-reader,index}.ts`, `web/src/db/postgres-reader.ts`
- Test: `web/src/read/market-reader.test.ts`

**Interfaces – Produces:**
```ts
type SeriesView = {
  indicator: IndicatorKey; region: { key: string; name: string; level: string }; frequency: Frequency; unit: string; decimals: number;
  points: Point[]; source: { name: string; url: string; attribution: string };
  retrievedAt: string; stale: boolean; classification: { shareLower: number; trend: "up" | "down" | "flat" } | null;
};
interface MarketReader { getSeries(indicator: IndicatorKey, regionKey: string): Promise<SeriesView | null> }
getMarketReader(): MarketReader
```
`retrievedAt` is the end of the last successful import run in which the series was checked. For calculated series it is the oldest `retrievedAt` of their inputs. `getMarketReader` uses `DATABASE_READ_URL`, with `MARKET_DATA=fixture` the `FixtureReader`. The latter throws if `DATABASE_READ_URL` is set at the same time. `src/read/index.ts` is the only place where user interface and database are connected; the rule from the Global Constraints applies to pages and components.

- [ ] **Step 1:** Write one shared test suite for both implementations: the last point of `mortgage_rate` is 4.26 and provisional; an unknown region returns `null`; with `now` = 2026-12-27 `mortgage_rate` is not `stale`, with 2027-06-01 it is. In addition an architecture test: no file in `src/app` or `src/components` imports `@/db`, `@/import` or `pg`, and `src/{domain,sources,import,db}` import neither `next` nor `react`.
- [ ] **Step 2:** Run `pnpm vitest run src/read`, expected FAIL.
- [ ] **Step 3:** Implement, with the clock as a constructor parameter.
- [ ] **Step 4:** Run the tests, expected PASS.
- [ ] **Step 5:** Commit `feat: add market reader interface`.

---

### Task 7: Home page with purchase timing curve and trend

**Files:**
- Create: `web/src/components/{series-chart,chart-options,affordability-panel,scenario-form,data-table,source-note}.tsx` (`chart-options.ts` without JSX; `scenario-form` **[Removed]**), `web/playwright.config.ts`, `web/e2e/home.spec.ts`
- Modify: `web/src/app/page.tsx`, `web/messages/de.json`
- Test: `web/src/components/chart-options.test.ts`

**Interfaces:**
- Consumes: `getMarketReader`, `applyScenario` **[Removed]**, `cheapPeriods`, `shareLower`, `linearTrend`, `movingAverage`.
- Produces:
```ts
type TrendMode = "off" | "auto" | "average" | "draw";
type Range = "5y" | "10y" | "all";
type DrawnLine = { from: { period: string; value: number }; to: { period: string; value: number } };
buildChartOptions(input: { series: { label: string; points: Point[]; axis: "left" | "right" }[]; range: Range; trend: TrendMode; drawn?: DrawnLine; highlighted?: Set<string> }): EChartsOption
<SeriesChart series highlighted? />  // contains range, trend selection and table view
```

**Behaviour and fixed texts:**
- Heading "Kaufzeitpunkt Deutschland". Sentence: "Eine typische Rate war im {quarter} schwerer zu tragen als in {percent} % der übrigen Quartale seit 2005." With the fixtures: Q2 2026, 68 %.
- Below the curve: "100 = Durchschnitt seit 2005. Höher heißt schwerer tragbar. Gerechnet mit 30 Jahren Laufzeit und bundesweitem Einkommen je Einwohner, ohne Nebenkosten und Eigenkapital."
- Below that, price index and mortgage rate on top of each other with two axes and the text: "Steigende Zinsen drücken auf die Preise, erzwingen aber keinen Rückgang. Vom 2. Quartal 2022 bis zum 1. Quartal 2024 fiel der Preisindex um rund 13 %."
- Trend lines end at the last data point. "Selbst zeichnen": two clicks on data points, a third click starts again. By keyboard, start and end period can be chosen in two select fields.
- Moving average: 12 months or 4 quarters.
- **[Removed]** Scenario: rate −3 to +3 in steps of 0.25, prices −30 to +30 in steps of 1. Initial values 0. Output old and new, label "Rechenbeispiel, keine Prognose".
- Provisional values are marked "vorläufig" in table and tooltip.
- The page is rendered per request (`dynamic = "force-dynamic"`), so that the build needs no database. Load ECharts only in the browser and only with the modules needed.

- [ ] **Step 1:** Write unit tests for `buildChartOptions`: `5y` shows 20 quarters; the automatic trend line has exactly two points, the second on the last period; two series give two axes; `off` gives no trend series.
- [ ] **Step 2:** Write the Playwright test, server with `MARKET_DATA=fixture`: sentence with "68 %" visible; **[Removed]** scenario +1 and −5 shows "114,2 statt 106,9"; the table view contains "1. Quartal 2015" and "81,2"; trend line can be set by keyboard; view at 375 px without horizontal scrolling. `testDir: "e2e"`.
- [ ] **Step 3:** Run both, expected FAIL.
- [ ] **Step 4:** Implement.
- [ ] **Step 5:** Run the tests, expected PASS. Also look at the page with real data in the browser.
- [ ] **Step 6:** Commit `feat: add affordability page with trends and scenarios`.

---

### Task 8: Tiles and detail pages

**Files:**
- Create: `web/src/components/{indicator-tile,tile-grid}.tsx`, `web/src/components/tile-layout.ts`, `web/src/app/indicators/[slug]/page.tsx`, `web/src/app/indicators/slugs.ts`, `web/e2e/tiles.spec.ts`
- Modify: `web/src/app/page.tsx`, `web/messages/de.json`
- Test: `web/src/components/tile-layout.test.ts`

**Interfaces:**
- Consumes: `getMarketReader`, `SeriesChart`.
- Produces:
```ts
const TILES = ["deposit_rate", "mortgage_rate", "pfandbrief_yield", "inflation", "house_price_index", "gdp_growth"] as const;
type TileLayout = { order: IndicatorKey[]; hidden: IndicatorKey[] };
parseTileLayout(raw: string | null): TileLayout   // localStorage key "groundy.tiles.v1"
```
Slugs in the same order: `deposit-rate`, `mortgage-rate`, `pfandbrief-yield`, `inflation`, `house-price-index`, `gdp-growth`.

**Behaviour:**
- Tile: name, value, period, classification, small curve, region, source, date of the data. Text: "Höher als in {percent} % der letzten 10 Jahre, Trend steigend|fallend|seitwärts". Without a classification: "Zu wenige Daten für eine Einordnung".
- `stale`: "Daten möglicherweise veraltet". Error or `null`: "Daten derzeit nicht verfügbar", the other tiles keep loading (a `Suspense` boundary and error handling of its own per tile).
- Arrange through "Anpassen": buttons for up, down, hide; "Zurücksetzen". Not drag and drop alone.
- An unknown slug gives 404.

- [ ] **Step 1:** Write unit tests for `parseTileLayout`: `null`, `"{"` and a wrong type give the default; unknown keys are dropped; duplicates are dropped; new tiles are added at the end.
- [ ] **Step 2:** Write Playwright tests: six tiles visible; `FIXTURE_FAIL=gdp_growth` shows one error tile and five intact ones (a server start of its own as a second Playwright project); a hidden tile stays hidden after reloading; a click on Bauzins opens `/indicators/mortgage-rate` with "4,26 %" and "vorläufig"; `/indicators/unknown` returns 404.
- [ ] **Step 3:** Run, expected FAIL.
- [ ] **Step 4:** Implement, `FIXTURE_FAIL` only in the `FixtureReader`.
- [ ] **Step 5:** Run the tests, expected PASS.
- [ ] **Step 6:** Commit `feat: add configurable indicator tiles`.

---

### Task 9: Security, containers and acceptance

**Files:**
- Create: `web/src/proxy.ts`, `web/Dockerfile`, `.dockerignore`, `README.md`, `web/e2e/security.spec.ts`
- Modify: `web/next.config.ts`, `compose.yaml`

**Behaviour:**
- CSP with a nonce for scripts, `default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, `form-action 'self'`. `style-src 'self' 'unsafe-inline'` is allowed for ECharts. In addition `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` without camera, microphone and location. No `X-Powered-By`.
- One image, two start commands: web and import. Does not run as root. The web container gets only `DATABASE_READ_URL`, the import only `DATABASE_URL`.
- README (originally planned in German, now English): requirements, start, import, tests, structure, later separation of the backend.

- [ ] **Step 1:** Write the Playwright test: headers present; no CSP violations in the console on the home page and a detail page; no request to a foreign host. Run it, expected FAIL.
- [ ] **Step 2:** Implement, run the test, expected PASS.
- [ ] **Step 3:** `docker compose up --build -d --wait`, run migration and import in the container, open the home page. Expected: curve with real data. `docker compose stop db`: the page answers with error tiles, not with a crash.
- [ ] **Step 4:** Run `./nextjs-guardrails/bin/verify`, expected: all checks including `e2e` passed.
- [ ] **Step 5:** Commit `feat: harden and containerise the app`.
