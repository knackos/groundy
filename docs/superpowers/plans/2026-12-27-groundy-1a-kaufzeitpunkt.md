# Groundy 1a: Kaufzeitpunkt Deutschland – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine lokal lauffähige, öffentliche Webseite zeigt die Kaufzeitpunkt-Kurve für Deutschland, Finanz- und Wirtschaftskacheln, Trendwerkzeuge und Szenarien aus einer eigenen, täglich aktualisierbaren Datenbank.

**Architecture:** Ein Import-Befehl holt Reihen über Adapter, prüft sie und schreibt sie nach PostgreSQL. Reine Fachfunktionen berechnen Index und Einordnung. Die Next.js-Oberfläche liest ausschließlich über das Interface `MarketReader`, hinter dem später ein eigenes Backend stehen kann.

**Tech Stack:** Next.js 16.5.3, React 19, TypeScript 6.0.3, pnpm 12.31.0, Node 24.24.0, PostgreSQL 18, `pg`, `zod`, `echarts` 6, `next-intl` 4, Vitest, `@testcontainers/postgresql`, Playwright 1.66.1.

**Spec:** `docs/superpowers/specs/2026-12-27-groundy-teil-1-design.md`

## Aufteilung der Spec

- **1a (dieser Plan):** alles auf Ebene Deutschland. Ergibt für sich ein nutzbares Produkt.
- **1b (eigener Plan danach):** Ortssuche, Bundesland, Kreis, Gemeinde, Kreistyp-Kurve, Arbeitslosenquote, Einwohner, Altersstruktur, Gewerbe, Insolvenzen. Beginnt mit der Klärung der regionalen Quellen. Das Datenmodell aus Task 4 ist darauf ausgelegt.
- **Veröffentlichung:** nach der Hosting-Entscheidung, inklusive Backups, Anfragenbegrenzung, Impressum und Datenschutzerklärung.

## Ergebnis der Quellenprüfung (27.12.2026)

Alle Reihen wurden ohne Zugangsdaten abgerufen. Eurostat ersetzt GENESIS für Preisindex, Einkommen, Einwohner und BIP; die Preise dort entsprechen den Destatis-Werten. Die Kurve beginnt deshalb **2005-Q1**, nicht 2003.

| `indicator` | Abruf | Auswahl | Beginn |
|---|---|---|---|
| `deposit_rate` | EZB `https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.DFR.LEV?format=csvdata` | letzter Tageswert je Monat | 1999-01 |
| `mortgage_rate` | Bundesbank `https://api.statistiken.bundesbank.de/rest/data/BBIM1/M.DE.B.A2C.A.R.A.2250.EUR.N?format=csv&lang=de` | alle | 2003-01 |
| `pfandbrief_yield` | Bundesbank `.../rest/data/BBSIS/M.I.UMR.RD.EUR.MFISX.B.X100.A.R.A.A._Z._Z.A?format=csv&lang=de` | alle | 1955-08 |
| `cpi` | Bundesbank `.../rest/data/BBDP1/M.DE.N.VPI.C.A00000.I20.A?format=csv&lang=de` | alle (2020 = 100) | 1991-01 |
| `house_price_index` | Eurostat `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hpi_q?geo=DE&purchase=TOTAL&format=JSON` | `unit=I25_Q` | 2005-Q1 |
| `disposable_income` | Eurostat `.../data/nasq_10_nf_tr?geo=DE&na_item=B6G&sector=S14_S15&direct=RECV&format=JSON` | `unit=CP_MEUR`, `s_adj=NSA` | 1999-Q1 |
| `population` | Eurostat `.../data/namq_10_pe?geo=DE&na_item=POP_NC&format=JSON` | `unit=THS_PER`, `s_adj=NSA` | 1991-Q1 |
| `gdp_growth` | Eurostat `.../data/namq_10_gdp?geo=DE&na_item=B1GQ&unit=CLV_PCH_SM&format=JSON` | `s_adj=SCA` | 1992-Q1 |

Berechnet: `affordability_index` (Task 2) und `inflation` (Veränderung von `cpi` zum Vorjahresmonat in %).

Aufgezeichnete Antworten liegen in `docs/superpowers/plans/fixtures/`. **Alle Prüfwerte in diesem Plan gelten für diese Dateien**, nicht für Live-Daten, weil Ämter Werte revidieren.

## Global Constraints

- TypeScript 6.0.x, keine neuere Hauptversion (Guardrails). `./nextjs-guardrails/bin/verify` muss durchlaufen.
- Konfiguration der Guardrails, `.github/`, `lefthook.yml`, ESLint, Prettier, Vitest- und Playwright-Konfiguration nach dem Anlegen nur nach Rückfrage ändern.
- `src/domain`, `src/sources`, `src/import` und `src/db` importieren nichts aus `next` oder `react`. Seiten und Komponenten importieren nie aus `src/db`, `src/import` oder `pg`.
- Schemaänderungen nur als SQL-Dateien `db/migrations/V###__name.sql` (Flyway-Namensschema). Keine Trigger, keine gespeicherten Prozeduren. Marktdaten im Schema `market`.
- Alle Texte der Oberfläche stehen in `web/messages/de.json`. Zahlen und Daten im Format `de-DE`.
- Keine Wertung als gut oder schlecht, keine Kaufempfehlung. Szenarien tragen „Rechenbeispiel, keine Prognose“.
- Jeder Wert zeigt Region, Quelle und Datenstand.
- Keine Drittanbieter-Skripte oder extern geladenen Schriften. Keine Live-Abrufe in Tests.
- Das Repository ist öffentlich. Keine Geheimnisse, auch nicht in Tests, Beispielen oder der Historie. `.env.example` enthält nur Platzhalter.

## Review Focus

1. Eine Quelle liefert plötzlich nur noch einen Teil der Historie: Lieferung ablehnen, alten Stand behalten (Task 5).
2. Das laufende Quartal hat erst einen oder zwei Monatszinsen: keinen Indexpunkt berechnen (Task 2).
3. Leere oder nicht numerische Werte in einer Quelle: als Lücke behandeln, nie als 0 (Task 3).
4. Szenario drückt den Zins auf oder unter 0: bei 0 begrenzen, kein `NaN` (Task 2).
5. Gespeicherte Kachel-Anordnung ist defekt oder enthält unbekannte Kacheln: Standard anzeigen, nicht abstürzen (Task 8).

## Dateistruktur

```
compose.yaml                      PostgreSQL lokal, legt Rolle groundy_read an
db/init/01-roles.sql              Rollen für die lokale Datenbank
db/migrations/V001__market.sql    Schema, Tabellen, Sicht, Leserechte
web/src/domain/                   types, affordability, inflation, classify, trend, period
web/src/sources/                  bundesbank, ecb, eurostat, catalogue
web/src/db/                       migrate, series-store, postgres-reader
web/src/import/                   run-import, notifier, cli
web/src/read/                     market-reader (Interface), fixture-reader, index (Auswahl)
web/src/app/                      Seiten
web/src/components/               Kachel, Diagramm, Szenario, Kachelauswahl
web/test/fixtures/                Kopie der aufgezeichneten Antworten
web/e2e/                          Playwright
```

---

### Task 1: Anwendung mit Guardrails

**Voraussetzung:** Der erste Commit mit Skills und `docs/` liegt auf `main`. Auf einem Feature-Branch arbeiten.

**Files:**
- Create: `web/` (create-next-app), `web/messages/de.json`, `web/src/i18n/request.ts`, `web/src/app/layout.tsx`, `web/src/app/page.tsx`
- Generated by init: `nextjs-guardrails.json`, `lefthook.yml`, `CLAUDE.md`, `.github/workflows/verify-nextjs.yml`
- Test: `web/src/i18n/messages.test.ts`

**Interfaces:**
- Produces: App in `web/`, Alias `@/*` auf `web/src/*`, `next-intl` ohne Sprachpfad mit fester Locale `de`.

- [ ] **Step 1:** App anlegen: `pnpm create next-app@16.5.3 web --ts --app --src-dir --eslint --no-tailwind --import-alias "@/*" --use-pnpm`, darin entstandenes `.git` entfernen, TypeScript auf `6.0.3` festlegen.
- [ ] **Step 2:** `./nextjs-guardrails/bin/init --app web` ausführen. Erwartet: Konfiguration und Hook geschrieben.
- [ ] **Step 3:** Test schreiben: `messages.test.ts` prüft `messages.app.title === "Groundy"` und `messages.disclaimer === "Keine Anlage- oder Kaufberatung."`. Ausführen, erwartet FAIL.
- [ ] **Step 4:** `next-intl` einrichten, Texte anlegen. Layout mit `lang="de"`, Systemschrift, Titel und Hinweis im Fuß. Platzhalterinhalte und `next/font/google` entfernen.
- [ ] **Step 5:** `./nextjs-guardrails/bin/verify` ausführen, erwartet: alle Prüfungen bestanden, `e2e` übersprungen.
- [ ] **Step 6:** Commit `feat: add Next.js app with guardrails`.

**GitHub-Schutz:** Sobald der Workflow auf `main` liegt, den Auftraggeber bitten, `./nextjs-guardrails/bin/protect` auszuführen (GitHub CLI, Adminrechte). Das schaltet CodeQL, Secret Scanning, Push Protection, Dependabot-Meldungen und den Merge-Schutz ein. Nicht selbst ausführen.

**Hinweis CI:** Der Workflow lädt alle Submodule. `.agent-skills` nutzt eine SSH-Adresse. Falls das Repository `agent-skills` privat ist, scheitert der Checkout. Dann den Auftraggeber fragen, bevor `.github/` geändert wird.

---

### Task 2: Fachlogik

**Files:**
- Create: `web/src/domain/{types,period,affordability,inflation,classify,trend}.ts`
- Create: `web/test/fixtures/` (Kopie aus `docs/superpowers/plans/fixtures/`)
- Test: je Datei `*.test.ts` daneben

**Interfaces – Produces:**
```ts
type Frequency = "month" | "quarter" | "year";
type Point = { period: string; value: number; provisional: boolean }; // period = erster Tag, "2026-04-01"
// Reihen sind immer aufsteigend nach period sortiert.
annuityFactor(ratePercent: number): number
buildAffordabilityIndex(input: { housePrices: Point[]; mortgageRates: Point[]; income: Point[]; population: Point[] }): Point[]
cheapPeriods(index: Point[]): Set<string>
applyScenario(input: { index: number; ratePercent: number; rateDelta: number; priceDeltaPercent: number }): number
yearOverYear(points: Point[]): Point[]
classify(points: Point[], frequency: Frequency, flatThreshold: number): { shareLower: number; trend: "up" | "down" | "flat" } | null
shareLower(points: Point[]): number
linearTrend(points: Point[]): { start: number; end: number }
movingAverage(points: Point[], window: number): Point[]
```

**Regeln:**
- `annuityFactor`: `m / (1 - (1+m)^-360)` mit `m = ratePercent / 1200`; bei Zins ≤ 0: `1/360`.
- Index je Quartal: `Preisindex * annuityFactor(Mittel der drei Monatszinsen) / (Summe Einkommen der letzten vier Quartale / Einwohner)`, danach Durchschnitt aller Quartale = 100. Ein Quartal entsteht nur, wenn alle Eingaben vollständig sind. `provisional`, sobald eine Eingabe vorläufig ist.
- `cheapPeriods`: die `floor(n * 0.2)` niedrigsten Quartale.
- `applyScenario`: `index * (1 + priceDeltaPercent/100) * annuityFactor(max(0, rate + rateDelta)) / annuityFactor(rate)`.
- `shareLower`: Anteil der **übrigen** Werte, die kleiner als der letzte sind (Nenner `n - 1`).
- `classify`: `shareLower` über die letzten 10 Jahre; `null` bei weniger als 5 Jahren Abdeckung. Trend: Regressionssteigung über die letzten 12 Monate, 4 Quartale oder 5 Jahre, multipliziert mit (Anzahl − 1). Betrag unter `flatThreshold` ist `flat`.
- `linearTrend`: Regression nach Position, liefert Werte am ersten und letzten Punkt.

- [ ] **Step 1:** Tests schreiben:
```ts
expect(400_000 * annuityFactor(1.2)).toBeCloseTo(1324, 0);
expect(400_000 * annuityFactor(3.8)).toBeCloseTo(1864, 0);
expect(annuityFactor(0)).toBeCloseTo(1 / 360, 10);
expect(applyScenario({ index: 106.87, ratePercent: 11.72 / 3, rateDelta: 1, priceDeltaPercent: -5 })).toBeCloseTo(114.23, 1);
expect(applyScenario({ index: 100, ratePercent: 1, rateDelta: -3, priceDeltaPercent: 0 })).toBeCloseTo(100 * (1 / 360) / annuityFactor(1), 6);
```
  Weitere Fälle: zwei statt drei Monatszinsen ergeben keinen Punkt; eine Lücke im Einkommen lässt vier Quartale ausfallen; vorläufige Eingabe macht den Punkt vorläufig; `shareLower` von `[1,2,3,2]` ist `1/3`; `classify` liefert `null` bei 4 Jahren; Trend `flat` knapp unter und `up` knapp über der Schwelle; leere Listen werfen nicht.
- [ ] **Step 2:** `pnpm vitest run src/domain` ausführen, erwartet FAIL.
- [ ] **Step 3:** Funktionen umsetzen. `inflation.ts` enthält `yearOverYear`, `trend.ts` enthält `linearTrend` und `movingAverage`.
- [ ] **Step 4:** Tests ausführen, erwartet PASS.
- [ ] **Step 5:** Commit `feat: add affordability index and trend calculations`.

---

### Task 3: Quellen-Adapter und Katalog

**Files:**
- Create: `web/src/sources/{bundesbank,ecb,eurostat,catalogue}.ts`
- Test: `web/src/sources/{bundesbank,ecb,eurostat,catalogue}.test.ts`

**Interfaces:**
- Consumes: `Point`, `Frequency`, `buildAffordabilityIndex` aus Task 2.
- Produces:
```ts
class SourceFormatError extends Error {}
parseBundesbankCsv(text: string): Point[]
parseEcbDailyCsv(text: string): Point[]                                  // letzter Wert je Monat
parseEurostatJson(body: unknown, select: Record<string, string>): Point[]
type SourceKey = "ecb" | "bundesbank" | "eurostat";
type SeriesDefinition = {
  indicator: IndicatorKey; source: SourceKey; url: string; externalKey: string; frequency: Frequency;
  unit: "percent" | "index" | "million_eur" | "thousand_persons"; min: number; max: number;
  staleAfterDays: number; parse: (body: string) => Point[];
};
const CATALOGUE: SeriesDefinition[];
type IndicatorKey  // die acht Schlüssel der Quellentabelle plus "inflation" und "affordability_index"
```

**Werte des Katalogs:**

| indicator | min | max | staleAfterDays |
|---|---|---|---|
| `deposit_rate` | -2 | 20 | 70 |
| `mortgage_rate`, `pfandbrief_yield` | -2 | 20 | 120 |
| `cpi` | 10 | 1000 | 120 |
| `house_price_index` | 10 | 1000 | 300 |
| `disposable_income` | 100000 | 5000000 | 300 |
| `population` | 50000 | 120000 | 300 |
| `gdp_growth` | -30 | 30 | 240 |

`staleAfterDays` zählt ab Periodenbeginn des jüngsten Werts. Für berechnete Reihen gilt 120 (`inflation`) und 300 (`affordability_index`).

**Formatdetails:** Bundesbank-CSV beginnt mit BOM, Trennzeichen `;`, Dezimalkomma, dritte Spalte `Vorläufiger Wert`; Kopf- und Bemerkungszeilen passen nicht auf `^\d{4}-\d{2};`. Eurostat: Position eines Werts ergibt sich aus `id`, `size` und `category.index`, Status `p` ist vorläufig, fehlende Position ist eine Lücke. Bei Eurostat muss jede Dimension mit mehr als einer Ausprägung außer `time` in `select` stehen, sonst `SourceFormatError`.

- [ ] **Step 1:** Tests gegen die Fixtures schreiben:
```ts
expect(at(parseBundesbankCsv(rate), "2026-10-01")).toEqual({ period: "2026-10-01", value: 4.26, provisional: true });
expect(at(parseEurostatJson(hpi, { unit: "I25_Q" }), "2022-04-01").value).toBe(109.6);
expect(at(parseEurostatJson(gdp, { s_adj: "SCA" }), "2026-07-01").value).toBe(1.1);
expect(parseEcbDailyCsv(dfr).at(-1)).toMatchObject({ period: "2026-12-01", value: 2.75 });
// Abnahme der Kernkurve
expect(index).toHaveLength(86);
expect(at(index, "2015-01-01").value).toBeCloseTo(81.24, 1); // Tiefstwert
expect(at(index, "2022-10-01").value).toBeCloseTo(121.46, 1); // Höchstwert
expect(at(index, "2026-04-01").value).toBeCloseTo(106.87, 1);
expect(shareLower(index)).toBeCloseTo(58 / 85, 3);
```
  Weitere Fälle: Zeile `2026-11;.;` und leerer Wert erzeugen keinen Punkt; HTML-Fehlerseite, leerer Text und JSON ohne `value` werfen `SourceFormatError`; fehlende Auswahl bei mehreren Ausprägungen wirft.
- [ ] **Step 2:** `pnpm vitest run src/sources` ausführen, erwartet FAIL.
- [ ] **Step 3:** Adapter und Katalog umsetzen, Eurostat-Antwort mit `zod` prüfen.
- [ ] **Step 4:** Tests ausführen, erwartet PASS.
- [ ] **Step 5:** Commit `feat: add ECB, Bundesbank and Eurostat adapters`.

---

### Task 4: Datenbankschema und Speicherung

**Files:**
- Create: `compose.yaml`, `db/init/01-roles.sql`, `db/migrations/V001__market.sql`, `web/src/db/{migrate,series-store}.ts`, `web/test/postgres.ts`, `.env.example`
- Test: `web/src/db/series-store.test.ts`

**Interfaces:**
- Consumes: `Point`, `Frequency`, `IndicatorKey`, `SourceKey`.
- Produces:
```ts
migrate(pool: Pool, directory: string): Promise<string[]>   // angewandte Versionen, Tabelle public.schema_version
type SeriesRef = { indicator: IndicatorKey; regionKey: string; source: SourceKey | "groundy"; frequency: Frequency; variant?: string; externalKey?: string; formulaVersion?: number };
ensureSeries(client: PoolClient, ref: SeriesRef): Promise<string>
readLatest(client: PoolClient, seriesId: string): Promise<Point[]>
writePoints(client: PoolClient, seriesId: string, points: Point[], importRunId: string, recordedAt: Date): Promise<number> // Zahl neuer Zeilen
startTestDatabase(): Promise<{ admin: Pool; reader: Pool; stop(): Promise<void> }>  // test/postgres.ts, Testcontainers
```

**Schema `market`** (Spec Abschnitt 8, bindend). IDs sind `bigint generated always as identity`, Texte `text` mit `check` für Aufzählungen:
- `source(id, key unique, name, url, license, attribution)`
- `indicator(id, key unique, unit, decimals, flat_threshold numeric)`
- `region(id, official_key, level, name, parent_id, district_type, valid_from date, valid_to date null, unique(level, official_key, valid_from))`, Ebenen `country|state|district|municipality|district_type`
- `region_postal_code(region_id, postal_code, primary key(region_id, postal_code))`
- `series(id, indicator_id, region_id, source_id, frequency, variant not null default '', external_key, kind 'sourced'|'derived', formula_version, unique(indicator_id, region_id, source_id, frequency, variant))`
- `import_run(id, source_id, started_at, finished_at, status 'running'|'succeeded'|'partial'|'failed', rows_written, error)`
- `observation(series_id, period date, value numeric, status 'final'|'provisional', recorded_at timestamptz, import_run_id, primary key(series_id, period, recorded_at))`
- Sicht `latest_observation`: je Reihe und Periode die Zeile mit jüngstem `recorded_at`.

**Stammdaten in V001:** Region `DE` („Deutschland“, `country`, gültig ab 1990-10-03). Quellen `ecb`, `bundesbank`, `eurostat`, `groundy` („Eigene Berechnung“). Vor dem Eintragen Lizenz und geforderten Nennungstext auf den Seiten der drei Anbieter nachlesen, auch für gewerbliche Nutzung. Steht eine Einschränkung im Weg, anhalten und den Auftraggeber fragen.

`flat_threshold`: Zinsen und Renditen 0.1, `inflation` und `gdp_growth` 0.3, `house_price_index`, `cpi` und `affordability_index` 1.0, `disposable_income` 5000, `population` 50.

**Rechte:** Rolle `groundy_read` nur mit `usage` auf `market` und `select`. Die Rolle entsteht lokal und im Test durch `01-roles.sql`, nicht durch die Migration.

- [ ] **Step 1:** Tests schreiben: Migration zweimal ausführen liefert beim zweiten Mal `[]`; `writePoints` mit gleichen Daten liefert `0`; geänderter Wert liefert `1`, `readLatest` gibt den neuen, die Tabelle beide Werte zurück; Wechsel nur von `provisional` zu `final` erzeugt ebenfalls eine Zeile; `reader` kann lesen, `insert` scheitert mit Code `42501`.
- [ ] **Step 2:** `pnpm vitest run src/db` ausführen, erwartet FAIL.
- [ ] **Step 3:** Umsetzen. PostgreSQL liefert `numeric` und `date` als Text: beim Lesen ausdrücklich in `number` und `YYYY-MM-DD` wandeln, ohne Zeitzone. Compose bindet nur an `127.0.0.1:5432`.
- [ ] **Step 4:** Tests ausführen, erwartet PASS.
- [ ] **Step 5:** Commit `feat: add market schema and series store`.

---

### Task 5: Import

**Files:**
- Create: `web/src/import/{run-import,notifier,cli}.ts`
- Modify: `web/package.json` (Skripte `db:migrate`, `market:import`, über `tsx`; `import` ist ein eingebauter pnpm-Befehl)
- Test: `web/src/import/run-import.test.ts`

**Interfaces:**
- Consumes: `CATALOGUE`, `SourceFormatError`, Speicherfunktionen aus Task 4, `buildAffordabilityIndex`, `yearOverYear`.
- Produces:
```ts
type Notifier = { sourceFailing(source: SourceKey, failures: number, error: string): Promise<void> };
runImport(deps: { pool: Pool; fetch: typeof fetch; now: () => Date; notifier: Notifier; catalogue?: SeriesDefinition[]; retryDelayMs?: number; only?: SourceKey }):
  Promise<{ source: SourceKey; status: "succeeded" | "partial" | "failed"; rowsWritten: number }[]>
```

**Regeln:**
- Quellen laufen unabhängig. Je Reihe eine Transaktion: ganz oder gar nicht.
- Zeitlimit 30 s, höchstens 3 Versuche mit Abstand `retryDelayMs`, dann doppelt (Standard 1000). Wiederholt wird bei Netzfehler, 429 und 5xx, nicht bei anderen 4xx.
- Reihe ablehnen, wenn: Format ungültig, ein Wert außerhalb `min`/`max`, eine Periode in der Zukunft, oder eine gespeicherte Periode in der Lieferung fehlt.
- Danach `inflation` und `affordability_index` aus den gespeicherten Reihen berechnen (Quelle `groundy`, `formula_version` 1). Fehlt eine Eingabe, bleibt der alte Stand.
- `sourceFailing` genau beim dritten Lauf in Folge mit Status ungleich `succeeded`. Die lokale Umsetzung schreibt ins Protokoll.
- Ein Advisory Lock verhindert parallele Läufe.
- CLI: `pnpm market:import [--source ecb]`, liest `DATABASE_URL`, Exit-Code 1, wenn eine Quelle nicht `succeeded` ist.

- [ ] **Step 1:** Tests mit Fixtures und nachgebildetem `fetch` schreiben: voller Lauf speichert 86 Indexwerte; zweiter Lauf schreibt 0 Zeilen; Eurostat antwortet 500, Bundesbank und EZB sind trotzdem `succeeded`; gekürzte Historie wird abgelehnt und der alte Stand bleibt; Zins `400` wird abgelehnt; 503, dann 200 gelingt; 404 wird nur einmal versucht; Meldung beim dritten, nicht beim zweiten oder vierten Fehlschlag.
- [ ] **Step 2:** `pnpm vitest run src/import` ausführen, erwartet FAIL.
- [ ] **Step 3:** Umsetzen.
- [ ] **Step 4:** Tests ausführen, erwartet PASS.
- [ ] **Step 5:** Einmal echt ausführen: `docker compose up -d --wait`, `pnpm db:migrate`, `pnpm market:import`. Erwartet: drei Quellen `succeeded`, zweiter Lauf 0 neue Zeilen.
- [ ] **Step 6:** Commit `feat: add repeatable market data import`.

---

### Task 6: Leseschnittstelle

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
`retrievedAt` ist das Ende des letzten erfolgreichen Importlaufs, in dem die Reihe geprüft wurde. Für berechnete Reihen ist es das älteste `retrievedAt` ihrer Eingaben. `getMarketReader` nutzt `DATABASE_READ_URL`, bei `MARKET_DATA=fixture` den `FixtureReader`. Letzterer wirft, wenn zugleich `DATABASE_READ_URL` gesetzt ist. `src/read/index.ts` ist die einzige Stelle, an der Oberfläche und Datenbank verbunden werden, die Regel aus den Global Constraints gilt für Seiten und Komponenten.

- [ ] **Step 1:** Eine gemeinsame Testreihe für beide Umsetzungen schreiben: letzter Punkt von `mortgage_rate` ist 4.26 und vorläufig; unbekannte Region liefert `null`; bei `now` = 2026-12-27 ist `mortgage_rate` nicht `stale`, bei 2027-06-01 schon. Dazu ein Architekturtest: keine Datei in `src/app` oder `src/components` importiert `@/db`, `@/import` oder `pg`, und `src/{domain,sources,import,db}` importieren weder `next` noch `react`.
- [ ] **Step 2:** `pnpm vitest run src/read` ausführen, erwartet FAIL.
- [ ] **Step 3:** Umsetzen, Uhr als Parameter der Konstruktoren.
- [ ] **Step 4:** Tests ausführen, erwartet PASS.
- [ ] **Step 5:** Commit `feat: add market reader interface`.

---

### Task 7: Startseite mit Kaufzeitpunkt-Kurve, Trend und Szenario

**Files:**
- Create: `web/src/components/{series-chart,chart-options,affordability-panel,scenario-form,data-table,source-note}.tsx` (`chart-options.ts` ohne JSX), `web/playwright.config.ts`, `web/e2e/home.spec.ts`
- Modify: `web/src/app/page.tsx`, `web/messages/de.json`
- Test: `web/src/components/chart-options.test.ts`

**Interfaces:**
- Consumes: `getMarketReader`, `applyScenario`, `cheapPeriods`, `shareLower`, `linearTrend`, `movingAverage`.
- Produces:
```ts
type TrendMode = "off" | "auto" | "average" | "draw";
type Range = "5y" | "10y" | "all";
type DrawnLine = { from: { period: string; value: number }; to: { period: string; value: number } };
buildChartOptions(input: { series: { label: string; points: Point[]; axis: "left" | "right" }[]; range: Range; trend: TrendMode; drawn?: DrawnLine; highlighted?: Set<string> }): EChartsOption
<SeriesChart series highlighted? />  // enthält Zeitraum, Trendauswahl und Tabellenansicht
```

**Verhalten und feste Texte:**
- Überschrift „Kaufzeitpunkt Deutschland“. Satz: „Eine typische Rate war im {quartal} schwerer zu tragen als in {prozent} % der übrigen Quartale seit 2005.“ Mit den Fixtures: 2. Quartal 2026, 68 %.
- Unter der Kurve: „100 = Durchschnitt seit 2005. Höher heißt schwerer tragbar. Gerechnet mit 30 Jahren Laufzeit und bundesweitem Einkommen je Einwohner, ohne Nebenkosten und Eigenkapital.“
- Darunter Preisindex und Bauzins übereinander mit zwei Achsen und dem Text: „Steigende Zinsen drücken auf die Preise, erzwingen aber keinen Rückgang. Vom 2. Quartal 2022 bis zum 1. Quartal 2024 fiel der Preisindex um rund 13 %.“
- Trendlinien enden am letzten Datenpunkt. „Selbst zeichnen“: zwei Klicks auf Datenpunkte, dritter Klick beginnt neu. Per Tastatur sind Start- und Endperiode über zwei Auswahlfelder wählbar.
- Gleitender Durchschnitt: 12 Monate oder 4 Quartale.
- Szenario: Zins −3 bis +3 in Schritten von 0,25, Preise −30 bis +30 in Schritten von 1. Startwerte 0. Ausgabe alt und neu, Beschriftung „Rechenbeispiel, keine Prognose“.
- Vorläufige Werte sind in Tabelle und Tooltip als „vorläufig“ gekennzeichnet.
- Seite wird je Anfrage gerendert (`dynamic = "force-dynamic"`), damit der Build keine Datenbank braucht. ECharts nur im Browser und nur mit benötigten Modulen laden.

- [ ] **Step 1:** Unit-Tests für `buildChartOptions` schreiben: `5y` zeigt 20 Quartale; automatische Trendlinie hat genau zwei Punkte, der zweite auf der letzten Periode; zwei Reihen ergeben zwei Achsen; `off` ergibt keine Trendreihe.
- [ ] **Step 2:** Playwright-Test schreiben, Server mit `MARKET_DATA=fixture`: Satz mit „68 %“ sichtbar; Szenario +1 und −5 zeigt „114,2 statt 106,9“; Tabellenansicht enthält „1. Quartal 2015“ und „81,2“; Trendlinie per Tastatur setzbar; Ansicht bei 375 px ohne waagerechtes Scrollen. `testDir: "e2e"`.
- [ ] **Step 3:** Beide ausführen, erwartet FAIL.
- [ ] **Step 4:** Umsetzen.
- [ ] **Step 5:** Tests ausführen, erwartet PASS. Seite zusätzlich mit echten Daten im Browser ansehen.
- [ ] **Step 6:** Commit `feat: add affordability page with trends and scenarios`.

---

### Task 8: Kacheln und Detailseiten

**Files:**
- Create: `web/src/components/{indicator-tile,tile-grid}.tsx`, `web/src/components/tile-layout.ts`, `web/src/app/kennzahlen/[slug]/page.tsx`, `web/src/app/kennzahlen/slugs.ts`, `web/e2e/tiles.spec.ts`
- Modify: `web/src/app/page.tsx`, `web/messages/de.json`
- Test: `web/src/components/tile-layout.test.ts`

**Interfaces:**
- Consumes: `getMarketReader`, `SeriesChart`.
- Produces:
```ts
const TILES = ["deposit_rate", "mortgage_rate", "pfandbrief_yield", "inflation", "house_price_index", "gdp_growth"] as const;
type TileLayout = { order: IndicatorKey[]; hidden: IndicatorKey[] };
parseTileLayout(raw: string | null): TileLayout   // localStorage-Schlüssel "groundy.tiles.v1"
```
Slugs in derselben Reihenfolge: `leitzins`, `bauzins`, `pfandbriefrendite`, `inflation`, `preisindex`, `bip`.

**Verhalten:**
- Kachel: Name, Wert, Periode, Einordnung, kleine Kurve, Region, Quelle, Datenstand. Text: „Höher als in {prozent} % der letzten 10 Jahre, Trend steigend|fallend|seitwärts“. Ohne Einordnung: „Zu wenige Daten für eine Einordnung“.
- `stale`: „Daten möglicherweise veraltet“. Fehler oder `null`: „Daten derzeit nicht verfügbar“, die übrigen Kacheln laden weiter (eigene `Suspense`-Grenze und Fehlerbehandlung je Kachel).
- Anordnen über „Anpassen“: Schaltflächen nach oben, nach unten, ausblenden; „Zurücksetzen“. Kein reines Drag-and-drop.
- Unbekannter Slug ergibt 404.

- [ ] **Step 1:** Unit-Tests für `parseTileLayout` schreiben: `null`, `"{"` und falscher Typ ergeben den Standard; unbekannte Schlüssel entfallen; Duplikate entfallen; neue Kacheln werden hinten ergänzt.
- [ ] **Step 2:** Playwright-Tests schreiben: sechs Kacheln sichtbar; `FIXTURE_FAIL=gdp_growth` zeigt eine Fehlerkachel und fünf intakte (eigener Serverstart als zweites Playwright-Projekt); ausgeblendete Kachel bleibt nach Neuladen ausgeblendet; Klick auf Bauzins öffnet `/kennzahlen/bauzins` mit „4,26 %“ und „vorläufig“; `/kennzahlen/unbekannt` liefert 404.
- [ ] **Step 3:** Ausführen, erwartet FAIL.
- [ ] **Step 4:** Umsetzen, `FIXTURE_FAIL` nur im `FixtureReader`.
- [ ] **Step 5:** Tests ausführen, erwartet PASS.
- [ ] **Step 6:** Commit `feat: add configurable indicator tiles`.

---

### Task 9: Sicherheit, Container und Abnahme

**Files:**
- Create: `web/src/proxy.ts`, `web/Dockerfile`, `.dockerignore`, `README.md`, `web/e2e/security.spec.ts`
- Modify: `web/next.config.ts`, `compose.yaml`

**Verhalten:**
- CSP mit Nonce für Skripte, `default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, `form-action 'self'`. `style-src 'self' 'unsafe-inline'` ist für ECharts erlaubt. Dazu `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` ohne Kamera, Mikrofon und Standort. Kein `X-Powered-By`.
- Ein Image, zwei Startbefehle: Web und Import. Läuft nicht als root. Der Web-Container bekommt nur `DATABASE_READ_URL`, der Import nur `DATABASE_URL`.
- README auf Deutsch: Voraussetzungen, Start, Import, Tests, Aufbau, spätere Trennung des Backends.

- [ ] **Step 1:** Playwright-Test schreiben: Header vorhanden; keine CSP-Verstöße in der Konsole auf Startseite und Detailseite; keine Anfrage an einen fremden Host. Ausführen, erwartet FAIL.
- [ ] **Step 2:** Umsetzen, Test ausführen, erwartet PASS.
- [ ] **Step 3:** `docker compose up --build -d --wait`, Migration und Import im Container ausführen, Startseite aufrufen. Erwartet: Kurve mit echten Daten. `docker compose stop db`: Seite antwortet mit Fehlerkacheln, nicht mit Absturz.
- [ ] **Step 4:** `./nextjs-guardrails/bin/verify` ausführen, erwartet: alle Prüfungen inklusive `e2e` bestanden.
- [ ] **Step 5:** Commit `feat: harden and containerise the app`.
