# Groundy 3: Overview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make a grouped overview with marked indications the first page and move today's pages behind it as detail views.

**Architecture:** Today's page contents move to new routes first, unchanged. Pure functions then turn a series, climate value, noise level or facility into a mark with a reason. One set of server components renders the four groups on `/`, `/places/[key]` and `/location`.

**Tech Stack:** Next.js 16 (read `web/node_modules/next/dist/docs/` before writing routes), React 19, next-intl, Vitest, Playwright. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-27-groundy-part-3-overview-design.md`

## Global Constraints

- No overall grade, no count of marks, no recommendation.
- A mark always has a sign (`+`, `−`, `○`), a word and a reason; colour is only an addition.
- "nicht kartiert", "nicht gefunden", "nicht verfügbar" never carry a mark.
- A value of another level is always labelled with its region and level.
- Detail views keep their content and neutral wording.
- No chart and no map on an overview.
- All texts in `web/messages/de.json`; code, tests and docs in English.
- `/location` and `/location/details`: `noindex`, no address or coordinate in logs.
- Do not change guardrail, lint, TypeScript, Vitest or Playwright configuration. Do not delete a test: tests of moved pages move with them.

## Review Focus

1. A shared address link opened without JavaScript → the overview is complete, including "Lage und Umwelt" (Task 4).
2. The noise service hangs → every other line appears at once, noise says "Daten werden geladen …" (Task 4).
3. A town without its own unemployment rate → the line names the district and never looks like the town's (Task 3).
4. A point whose town is unknown, or outside Germany → "Ort" says so and the page does not fail (Task 4).
5. Only one of day and night noise is available → a band still marks the line, but "nicht kartiert" next to a failure reads "nicht verfügbar" (Task 2).

---

### Task 1: Move today's pages to detail routes

**Files:**
- Create: `web/src/app/market/page.tsx`, `web/src/app/places/[key]/figures/page.tsx`, `web/src/app/location/details/page.tsx`
- Modify: `web/src/app/page.tsx`, `web/src/app/places/[key]/page.tsx`, `web/src/app/location/page.tsx`, `web/src/app/location/href.ts`, `web/src/components/location-map.tsx`, `web/src/components/section.tsx`, `web/messages/de.json`
- Test: `web/src/app/location/href.test.ts`, `web/e2e/{home,tiles,source-failure,place,location,map,security}.spec.ts`

**Interfaces:**
- Produces: `locationDetailsHref(at: LatLon, address?: string): string`, `placeFiguresHref(key: string): string` (in `web/src/app/places/href.ts`); `Section` accepts `id?: string` for the `<section>` element.

- [ ] **Step 1:** In `href.test.ts`: `locationDetailsHref({ lat: 48.1578, lon: 11.58533 }, "A & B")` equals `/location/details?lat=48.15780&lon=11.58533&address=A+%26+B`. Run `pnpm vitest run src/app/location/href.test.ts` → fails.
- [ ] **Step 2:** Point the browser tests of the moved content to the new routes: `/` → `/market` in `home`, `tiles` and `source-failure`; `/places/01002000` → `/places/01002000/figures` in `place`; `/location` → `/location/details` in `location`, `map` and the map host test of `security`. In `security`, add `/market` and `/places/01002000/figures` to the paths with a chart. Tests that go through the search keep their expected URL and click "Details zum Ort" or "Details zu Lage und Umwelt" before checking moved content.
- [ ] **Step 3:** Move the page contents. `/market` has the heading "Markt in Deutschland" as `h1`, the range control, the curve, the comparison and the tiles; the tiles section has `id="figures"`. The three old routes temporarily render the search box, their `h1` and a link to their detail view ("Details zum Markt", "Details zum Ort", "Details zu Lage und Umwelt").
- [ ] **Step 4:** Each detail view has a link "Zum Überblick" to its overview; the one at an address keeps `lat`, `lon` and `address`. The town link on `/location/details` leads to `placeFiguresHref`, the tapped point on the map to `locationDetailsHref`. The `noscript` refresh of `/location/details` uses `locationDetailsHref(…) + "&complete"`.
- [ ] **Step 5:** `pnpm vitest run` and `pnpm exec playwright test` pass. Commit `refactor: move charts, tables and map to detail pages`.

---

### Task 2: Rules for the marks

**Files:**
- Create: `web/src/components/indications.ts`
- Test: `web/src/components/indications.test.ts`

**Interfaces:**
- Produces:

```ts
export type Mark = "favourable" | "unfavourable" | "neutral";
/** `reason` is a key below `overview.reasons`. */
export type Indication = { mark: Mark | null; reason: ReasonKey };
export type Overviewed = TileKey | "affordability_index" | "gdp_per_capita";
export function indicateSeries(series: SeriesView): Indication;          // throws for an indicator that is not Overviewed
export function indicateClimate(kind: keyof Climate, climate: ClimateValue | undefined): Indication;
export function indicateNoise(noise: Noise): Indication;
```

`ReasonKey` is a union of string literals, so that a missing text is a type error. The keys and texts:

| Key | Text |
|---|---|
| `burden.favourable` / `.unfavourable` / `.neutral` | Die Rate belastet das Einkommen weniger als im Durchschnitt seit 2005. / … stärker als … / … etwa so stark wie … |
| `rates.favourable` / `.unfavourable` / `.neutral` | Sinkende Zinsen machen Kredite günstiger. / Steigende Zinsen machen Kredite teurer. / Die Zinsen bewegen sich kaum. |
| `prices.…` | Sinkende Preise machen den Kauf günstiger, für Eigentümer sind sie ein Verlust. / Steigende Preise machen den Kauf teurer. / Die Preise bewegen sich kaum. |
| `growth.…` | Die Wirtschaft wächst. / Die Wirtschaft schrumpft. / Die Wirtschaft stagniert. |
| `unemployment.…` | Die Arbeitslosigkeit sinkt. / Die Arbeitslosigkeit steigt. / Die Arbeitslosigkeit ändert sich kaum. |
| `insolvencies.…` | Weniger Firmen werden insolvent. / Mehr Firmen werden insolvent. / Die Zahl ändert sich kaum. |
| `inflation` | Inflation treibt die Zinsen, entwertet aber auch Schulden. |
| `inhabitants` | Nicht mit den Vorjahren vergleichbar, weil sich die Datengrundlage 2024 geändert hat. |
| `age` | Das Alter allein ist weder gut noch schlecht. |
| `gdpPerCapita` | Nicht um die Inflation bereinigt, daher ohne Wertung. |
| `sun.…` | Mehr Sonne als im deutschen Durchschnitt. / Weniger … / Etwa so viel … wie … |
| `precipitation.…` | Weniger Niederschlag als im deutschen Durchschnitt. / Mehr … / Etwa so viel … wie … |
| `wind.…` | Weniger Wind als im deutschen Durchschnitt. / Mehr … / Etwa so viel … wie … |
| `noise` | Hier ist Verkehrslärm amtlich kartiert. |
| `facility` | Kann Lärm, Verkehr oder Schatten bringen. |
| `noTrend` | Keine Einordnung möglich: zu wenige Daten. |
| `unmapped` | Nicht kartiert heißt nicht leise. |
| `unavailable` | Daten derzeit nicht verfügbar |

- [ ] **Step 1:** Write `indications.test.ts`. A helper builds a `SeriesView` from indicator, last value and classification. Cases:
  - `affordability_index`: 95 favourable, 95.1 neutral, 104.9 neutral, 105 unfavourable; the classification does not matter.
  - `mortgage_rate`, `deposit_rate`, `pfandbrief_yield`, `house_price_index`, `unemployment_rate`, `company_insolvencies`: `down` favourable, `up` unfavourable, `flat` neutral, `null` → `{ mark: null, reason: "noTrend" }`.
  - `gdp_growth`: 0.3 favourable, 0.2 and −0.2 neutral, −0.3 unfavourable, also with `classification: null`.
  - `inflation`, `inhabitants`, `median_age`, `gdp_per_capita`: always neutral, also without a classification.
  - Climate with average 1000: sun 1050 favourable, 1049 neutral, 950 unfavourable; precipitation and wind 900 favourable, 901 neutral, 1100 unfavourable; `undefined` or `value: null` → `{ mark: null, reason: "unavailable" }`.
  - Noise: a band by day or by night → unfavourable, whatever the other one is; both `unmapped` → `{ mark: null, reason: "unmapped" }`; `unmapped` with `unavailable`, or both `unavailable` → `{ mark: null, reason: "unavailable" }`.
  - A series without points → `{ mark: null, reason: "unavailable" }`.
- [ ] **Step 2:** `pnpm vitest run src/components/indications.test.ts` → fails.
- [ ] **Step 3:** Implement. Compare climate as `value >= average * 1.05` and so on, so that the edges belong to the mark.
- [ ] **Step 4:** Tests pass. Commit `feat: judge figures from the view of a buyer`.

---

### Task 3: Overview for Germany and towns

**Files:**
- Create: `web/src/components/indication-line.tsx`, `web/src/components/overview-group.tsx`, `web/src/app/overview.tsx`, `web/e2e/overview.spec.ts`
- Modify: `web/src/app/page.tsx`, `web/src/app/places/[key]/page.tsx`, `web/src/app/globals.css`, `web/messages/de.json`, `web/e2e/source-failure.spec.ts`, `web/e2e/security.spec.ts`

**Interfaces:**
- Consumes: Task 2; `placeLevels`, `placeRows`, `loadSeries`, `loadPlace`, `placeFiguresHref`.
- Produces:

```tsx
// indication-line.tsx: one <li>; the mark is left out if `indication.mark` is null, the reason never is
export function IndicationLine(props: { name: string; value?: ReactNode; note?: ReactNode; indication: Indication }): ReactNode;
// overview-group.tsx: <section> with h2, <ul className="indications">, sources and the link to the details
export function OverviewGroup(props: { title: string; details?: { href: string; label: string }; sources?: ReactNode; children: ReactNode }): ReactNode;
// app/overview.tsx
export function MarketGroups(props: { complete?: boolean }): ReactNode;                  // Kaufzeitpunkt and Wirtschaft
export function TownGroup(props: { place: Place }): Promise<ReactNode>;
export function EmptyGroup(props: { kind: "town" | "location" }): ReactNode;
```

Texts: titles "Kaufzeitpunkt in Deutschland", "Wirtschaft in Deutschland", "Ort" (filled: "Ort: Kiel, Landeshauptstadt"), "Lage und Umwelt"; marks "+ eher günstig", "− eher ungünstig", "○ neutral"; empty groups "Bitte oben einen Ort oder eine Postleitzahl eingeben." and "Bitte oben eine Adresse eingeben."; `h1` "Überblick" on `/`, the name of the town on its page. Below the groups: "Die Einschätzungen gelten aus Sicht eines Käufers, jede für sich. Sie sind keine Empfehlung."

- [ ] **Step 1:** Write `overview.spec.ts` with the recorded data:
  - `/` has four regions with these titles and no `.chart-canvas`.
  - Kaufzeitpunkt: Belastung "eher ungünstig" (106.9); Bauzins "4,26 %", "Oktober 2026", "Trend steigend", "eher ungünstig"; Leitzins "Keine Einordnung möglich" and no mark; Preisindex and Inflation "neutral".
  - Wirtschaft: BIP "1,1 %" "eher günstig"; Arbeitslosenquote "neutral"; Firmeninsolvenzen "eher ungünstig"; Einwohner and Mittleres Alter "neutral".
  - The links lead to `/market` and `/market#figures`; from there a tile opens its indicator.
  - `/places/01002000`: "Ort" has five lines; Einwohner "252.668"; Arbeitslosenquote "7,9 %"; Firmeninsolvenzen "903" with "Schleswig-Holstein (Bundesland)"; "Lage und Umwelt" asks for an address.
  - Neuenkirchen through the search: Arbeitslosenquote names its "(Kreis)".
  - No horizontal scrolling at 320 px on `/` and `/places/01002000`.
- [ ] **Step 2:** In `source-failure.spec.ts`: on `/`, only the BIP line says "Daten derzeit nicht verfügbar", and it has no mark. In `security.spec.ts`: `/` and `/places/01002000` load nothing from elsewhere, now without waiting for a chart. Run the three files → fail.
- [ ] **Step 3:** Implement. Every line sits in its own `Suspense` with the name and "Daten werden geladen …". The sentence about ten years is the existing `classification.text`. Values of another level get the note "{region} ({level})". Series marked `stale` show the existing `stale` text. Sources: each distinct `source.attribution` of the group once, as a link.
- [ ] **Step 4:** Styles: groups in two columns from 60rem, one below; lines as a grid that wraps on a phone. New colours only for the sign, with `light-dark()` and a contrast of at least 4.5:1 on `--background`.
- [ ] **Step 5:** All tests pass. Commit `feat: start with an overview of grouped indications`.

---

### Task 4: Overview for an address

**Files:**
- Create: `web/src/app/location/heading.tsx` (heading and precision, shared by both address pages)
- Modify: `web/src/app/overview.tsx`, `web/src/app/location/page.tsx`, `web/src/app/location/details/page.tsx`, `web/messages/de.json`
- Test: `web/e2e/overview.spec.ts`, `web/e2e/security.spec.ts`

**Interfaces:**
- Consumes: Tasks 2 and 3; `loadFacilities`, `loadClimate`, `loadNoise`, `loadTownKey`, `isAbroad`, `locationDetailsHref`.
- Produces: `LocationGroup(props: { at: LatLon; address?: string; complete: boolean })`, `TownOfPoint(props: { at: LatLon })` in `app/overview.tsx`.

- [ ] **Step 1:** Extend `overview.spec.ts`:
  - Leopoldstraße 50 (`/location?lat=48.15780&lon=11.58533&address=…`): heading and precision as before; "Ort: München"; "Großes Gebäude" with "150 m" and "eher ungünstig"; one line starting "Nicht gefunden:" that names Tankstelle and contains "Einträge können fehlen", without a mark; Sonne "1.256" "eher günstig" (average 1,145); Niederschlag "eher ungünstig" (940 to 759); Wind "eher günstig" (2.5 to 3.36); Lärm Straße "60–64 dB" "eher ungünstig".
  - `/location?lat=52.51860&lon=13.37620` (Berlin): Lärm Straße has a band and "nicht verfügbar" for the night, and is marked; Lärm Schiene says "nicht kartiert", without a mark; Sonne "neutral" (1,131).
  - `?lat=54.32000&lon=10.13000` (nothing recorded): "Ort" and the facilities say "Daten derzeit nicht verfügbar", and there is no "eher günstig" in "Lage und Umwelt".
  - `?lat=55.00000&lon=7.00000`: "Dieser Punkt liegt außerhalb Deutschlands." and no lines.
  - The link "Details zu Lage und Umwelt" keeps point and address; the page is `noindex`; `?lat=x&lon=y` gives 404.
  - With JavaScript off, the Leopoldstraße page contains all lines above.
  - No horizontal scrolling at 320 px.
- [ ] **Step 2:** In `security.spec.ts`: `/location?lat=48.14020&lon=11.56000` contacts only our own server. Run both → fail.
- [ ] **Step 3:** Implement. Facilities, climate and each kind of noise load in their own `Part`; with `complete`, noise waits 8 seconds at most, as on the detail page. If `loadTownKey` gives a key without a municipality, "Ort" says "Der Ort dieses Punktes ist nicht bekannt."; `undefined` means "Daten derzeit nicht verfügbar". The group names OpenStreetMap (ODbL), Deutscher Wetterdienst (CC BY 4.0, GeoNutzV) and Umweltbundesamt, with the existing links.
- [ ] **Step 4:** Browser test for a slow source, in `overview.spec.ts` with the late Berlin recording: climate and market lines are visible while the facilities still say "Daten werden geladen …".
- [ ] **Step 5:** All tests pass. Commit `feat: show town and surroundings in the overview`.

---

### Task 5: Documentation and final check

**Files:**
- Modify: `README.md`, `docs/superpowers/specs/2026-12-27-groundy-part-3-overview-design.md`

- [ ] **Step 1:** README: a short section on the overview, the detail routes and where the rules for the marks live. Add an addendum to the spec if something turned out differently.
- [ ] **Step 2:** Look at `/`, `/places/01002000` and the Leopoldstraße page in light and dark, at 375 px and 1280 px.
- [ ] **Step 3:** `./nextjs-guardrails/bin/verify full` passes. Commit `docs: describe the overview`. Open a pull request; merging is up to the owner.
