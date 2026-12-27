# Groundy part 1: purchase timing and economic situation

As of 2026-12-27 · Status: approved on 2026-12-27
Basis: `docs/BRIEF.md` and the conversation about it.

Markers: **[Decided]** = set or confirmed by the client. **[Proposal]** = an assumption of this document that may be corrected. **[Removed]** = dropped later at the client's request, see the addenda.

Translated from German on 2026-12-27. Texts of the user interface are quoted in German, because that is the language of the interface.

## 1. Background and goal

The client is looking for a property and is the first customer. Existing providers each show only individual data. Groundy should bring them together, prepare them, and make them open to analysis with tools from financial trading (trend lines).

Part 1 answers these questions:

1. Do property prices fall when mortgage rates rise, and has that already happened?
2. Has there historically been a "sweet spot" of prices and mortgage rates, and where are we today?
3. Which direction do the series show?
4. How is the economy doing in the country, the federal state and the town?

## 2. Scope

### Included
- Financial indicators over time **[Decided]**
- Economic data for Germany, the federal state and the town **[Decided]**
- Classification of every indicator plus trend tools **[Decided]**
- General purchase timing curve **[Decided]**
- General scenarios, such as "rate +1 point, prices −5 %" **[Proposal] [Removed]**
- Landkreis (district) as a labelled substitute level when values for the town are missing **[Proposal]**

### Not included
- Bodenrichtwerte (official standard land values), Sprengnetter market price **[Decided, deferred]**
- Refugee accommodation as a location factor **[Decided, dropped permanently]**
- Personal calculator with purchase price, equity or income **[Decided]**
- Location, environment, map, address input: part 2 **[Proposal]**
- Sign-in (Google, Facebook), saved tile layout, subscriptions: directly after part 1 **[Proposal]**
- Crime and news: later **[Proposal]**

### What would be a failure
- A recommendation to buy, a traffic light or an overall grade instead of a classification that can be followed.
- A forecast that looks like a fact.
- A district or national value that looks like a value for the town.
- Figures without source and date.

## 3. What users see

Everything is public and usable without an account. Language: German. Texts are kept in translation files from the start so that English can follow.

### Home page "Kaufzeitpunkt"
```
Kaufzeitpunkt Deutschland
Eine typische Rate ist heute schwerer zu tragen als in XX % der Quartale seit 2003.
[curve: affordability index, cheap phases shaded]
[price index]  [mortgage rate]  [income]      period: 5 y | 10 y | all
trend line: off | automatic | draw yourself
```
The scenario line below it was **[Removed]**.

### Tiles
Every tile shows the current value, classification, a small curve, region, source and date of the data. A click opens the large curve with trend tools. Every tile loads on its own, an error affects only that tile.

- **Finance:** key interest rate (Leitzins), mortgage rate (Bauzins), Pfandbrief yield, inflation, price index.
- **Economy:** GDP, unemployment rate, population, age structure, business registrations, insolvencies.

Users can show, hide and reorder tiles. The layout is stored only in the browser. **[Proposal]**

### Place search
Input of federal state, town or postcode. If there are several matches, the user chooses. In part 1, "town" (Ort) means Gemeinde (municipality). Ortsteile (parts of a municipality) cannot be searched individually; the postcode leads to the municipality it belongs to. **[Proposal]** The page of a town shows town, district, federal state and Germany side by side, as far as values are available.

## 4. Calculations

### Affordability index (purchase timing curve)
```
burden(t) = price index(t) * instalment factor(t) / disposable income per inhabitant(t)
instalment factor(t) = m / (1 - (1 + m)^-360),  m = mortgage rate(t) / 12 as a decimal number
```
- Fixed term of 30 years (360 monthly instalments) at a constant rate **[Decided]**. A fixed initial repayment of 2 % was rejected, because it makes phases of low rates look too cheap through longer terms.
- At a rate of 0 the instalment factor is 1/360.
- Check values for €400,000: 1.2 % gives €1,324, 3.8 % gives €1,864 per month.
- Income per inhabitant, nationwide **[Proposal]**.
- Quarterly. The mortgage rate is the mean of the months of the quarter.
- All quantities nominal; income seasonally adjusted or as the sum of the last four quarters.
- Normalised: average of the whole period = 100. Higher means harder to bear.
- Start: the first quarter for which all three series are available, 2003 at the earliest, because the rate series starts there.
- "Cheap phase": quarters in the lowest fifth of all values **[Proposal]**.
- Purchase costs, equity and regional incomes are not included. This is stated visibly next to the curve.
- The formula has a version number. Changes lead to a recalculation.

### Kreistyp variant
Apart from the nationwide figure, the official price index exists only by Kreistyp (type of district), not per town. The page of a town shows the curve of its Kreistyp with nationwide income and names both. If the series is shorter, it is not extended artificially. If the source delivers only separate series for houses and flats, both are offered and not mixed.

### Classification of each indicator
- **Place in history:** share of the values of the last 10 years that were lower. With less than 5 years of data there is no classification, and a note says so.
- **Direction:** slope of a linear regression over the last 12 months (4 values for quarterly, 5 for yearly data): rising, falling or sideways. The threshold for "sideways" is set and documented per indicator.
- Neutral wording, for example "höher als in 70 % der letzten 10 Jahre, Trend fallend". No judgement as good or bad.

### Trend tools
Automatic trend line for the visible period, moving average, self-drawn line between two points. Lines end at the last data point. Drawn lines are not saved.

### Scenarios [Removed]
Rate ±3 points and prices ±30 % compared with today, income unchanged. Label: "Rechenbeispiel, keine Prognose".

### Rate and price
Both curves on top of each other, with a short explanatory text: rising rates put pressure on prices, but there is no automatism. The page does not claim a cause from the parallel movement alone.

Evidence for the text: the house price index (2025 = 100) fell from 109.6 in Q2 2022 to 95.5 in Q1 2024, that is by about 13 %. In Q3 2026 it stands at 100.4 (provisional).

## 5. Data sources

| Indicator | Source | State of the check |
|---|---|---|
| Key interest rate (deposit facility) | ECB `FM/D.U2.EUR.4F.KR.DFR.LEV` | retrieval tested |
| Mortgage rate (new business, effective rate) | Bundesbank `BBIM1/M.DE.B.A2C.A.R.A.2250.EUR.N` | retrieval tested, monthly from 01/2003 |
| Pfandbrief yield (mortgage Pfandbriefe) | Bundesbank `BBSIS/M.I.UMR.RD.EUR.MFISX.B.X100.A.R.A.A._Z._Z.A` | retrieval tested, current up to 11/2026 |
| Price index, nationwide | Destatis, statistic 61262 | values 2021 to 2026 seen on the website, long series to be checked through GENESIS |
| Price index by Kreistyp | Destatis, Statistischer Bericht (statistical report) | existence confirmed, format and start open |
| Inflation | Destatis consumer price index | open; the ECB series `ICP` ends 12/2025 and is unsuitable |
| Disposable income | Destatis, Volkswirtschaftliche Gesamtrechnungen (national accounts) | open |
| Unemployment rate country, state, district | interface of the Bundesagentur für Arbeit | district retrieval tested, time series retrieval documented |
| Unemployed per municipality | Bundesagentur für Arbeit, download | existence confirmed, no reliable rate |
| Population, age, business, insolvencies, GDP | Regionaldatenbank Deutschland | open; the server did not answer in the test, check regional depth per table |
| Places, postcodes, districts, Kreistyp | official Gemeindeverzeichnis (register of municipalities), BBSR district types | open; check the licence of the postcode mapping |

**Access:** GENESIS rejected the test retrieval without valid credentials (401). Plan for a free account of our own; credentials are kept only on the server.

**First step of the plan:** settle all open sources with real retrievals, including licence and attribution for commercial use.

- If an economic indicator is missing for the town, the next higher level applies, with a label.
- If it is missing entirely, the tile is dropped in part 1.
- Price index, mortgage rate and income are indispensable. If one of them is missing, the client is consulted before work continues.

## 6. Approaches

| | A: live without a database | **B: own data collection, one application** | C: separate backend |
|---|---|---|---|
| Advantage | quick to build | fast, resilient, source and date for every value | scales, an app of its own is possible |
| Disadvantage | depends on every source | database and retrievals to operate | two systems |

**[Decided]: B**, on the condition that the data model allows the database to move into a separate backend later.

## 7. Structure

- One Next.js 16 application (App Router, TypeScript, pnpm) with PostgreSQL. The checks from `nextjs-guardrails` apply.
- Four areas with clear boundaries:
  1. **Sources:** one adapter per source that translates raw data into the common format.
  2. **Import:** checks and stores values, triggers calculations.
  3. **Domain logic:** index and classification as pure functions without database and Next.js.
  4. **User interface:** reads only through a read interface.

### Rules for the later move
- Only the import and the read interface access the database. Pages and components never do so directly.
- Sources, import and domain logic import nothing from Next.js.
- The read interface returns types of its own, not database rows. An HTTP call can stand behind it later without changing the user interface.
- The schema is created by versioned SQL migrations that a backend in Java or Go can also run.
- No domain logic in triggers or stored procedures, no functions tied to a hosting provider.
- Market data is kept in a schema of its own, `market`. User data will later go into a separate schema `account`, without foreign keys between the two.

## 8. Data model

```
source 1--n series n--1 indicator
                series n--1 region (parent_id -> region)
                series 1--n observation n--1 import_run
```

| Table | Purpose and important fields |
|---|---|
| `source` | provider: name, URL, licence, attribution text |
| `indicator` | indicator: stable key (`mortgage_rate`), unit, decimals, threshold for "sideways" |
| `region` | official key, level (`country`, `state`, `district`, `municipality`, `district_type`), name, parent region, Kreistyp, valid from/to |
| `region_postal_code` | postcode to municipality, n:m |
| `series` | indicator + region + source + frequency + variant (for example house/flat), external key, `kind` = `sourced` or `derived`, formula version |
| `observation` | series, start of period, value, status (`final`, `provisional`), `recorded_at`, import run |
| `import_run` | source, start, end, result, count, error text |

Rules:
- **New indicators or places are new rows, not new columns or tables.**
- **Revisions are kept.** Official bodies correct values afterwards. A changed value creates a new row with a new `recorded_at`. The latest one is read. (Series, period, `recorded_at`) is unique.
- **Imports are repeatable.** Another run with the same data changes nothing.
- Values are `numeric`, periods `date`, points in time `timestamptz` in UTC.
- Regions have internal IDs. The official key is unique only together with its validity, because municipalities merge.
- Display names of the indicators are kept in the translation files, not in the database.
- Calculated series use the same tables and can be regenerated at any time.

## 9. Import and failures

- Daily, scheduled run per source, which can also be started by hand. Sources are independent of each other.
- Every answer is checked at the boundary: format, unit, period, plausible values. On a violation nothing from this series is taken over, and the last good state stays visible.
- Time limit and a limited number of retries with growing intervals.
- If a source fails three runs in a row, the operator is notified.
- If a value is older than usual for its frequency, the tile shows "Daten möglicherweise veraltet".

## 10. Security and data protection

- Part 1 creates no user accounts, and Groundy stores no personal usage profiles on the server.
- No third-party scripts, fonts are served by ourselves.
- The import is not publicly reachable. If the target environment requires a call over HTTP, it is protected with a secret. The user interface uses a database user that may only read.
- Search input is checked, requests are limited, security headers including a Content Security Policy are set.
- Impressum, privacy policy and the notice "keine Anlage- oder Kaufberatung" are part of the launch. The client supplies or checks the texts.

## 11. Tests

- Domain logic: unit tests with examples calculated by hand.
- Adapters: tests against stored real answers, including faulty ones. No live retrievals in CI.
- Import: tests against a real PostgreSQL for repetition, revision and partial failure.
- User interface: end-to-end tests for the home page, place search, substitute level and a failed tile.
- Accessibility: curves have a table view, colours are never the only distinguishing feature.

## 12. Part 1 is finished when

- the curve runs from the earliest possible quarter and shows cheap phases,
- a user can find every German municipality and can see level, source and date for every value,
- the failure of one source does not affect the other tiles,
- a second import of the same data adds no rows,
- `./nextjs-guardrails/bin/verify` passes.

## 13. Operation and repository

- **Target environment and budget: deliberately open.** The decision is made before publication and does not block development. Until then everything runs locally.
- To keep both paths open (own server or managed service):
  - Application and import run as containers, PostgreSQL is replaceable, configuration comes from environment variables.
  - The import is a standalone command that any scheduler can start. It works in small, resumable steps per source and region.
  - Failure notices go through a replaceable interface, locally into the log. The delivery channel follows with the target environment.
- Publication, backups, monitoring and request limits at server level are a section of their own after the decision.
- **Repository: public [Decided].** GitHub's security features (CodeQL, secret scanning, blocking checks) matter more to the client than secret source code. Consequence: secrets, credentials and user data never belong in the repository.

## 14. Left to the implementer

Chart library (must support two axes and custom lines), database access, translation library, design details, exact import times, thresholds for "sideways", plausibility limits.

## Addendum from the source check (2026-12-27, after approval)

- For Germany, price index, income, population and GDP come from Eurostat instead of GENESIS, because no credentials are needed there.
- The price series starts there in 2005. The purchase timing curve therefore runs from Q1 2005 instead of 2003.
- Inflation is calculated from the Bundesbank's consumer price index series.
- Implementation in two plans: 1a Germany, 1b federal state, district, town and Kreistyp.

## Addendum after implementing 1a (2026-12-27)

- **Scenarios are removed [Decided].** The client had the scenario calculator taken out of 1a entirely. The sections marked [Removed] stay as a record.
- **Language [Decided]:** everything technical is in English. Only the first language of the user interface is German.
- **One range for everything [Decided].** 1 month, 6 months, 1, 2, 5, 10 years or all, chosen once for all charts and tiles and kept in the browser. The default is 10 years. Quarterly series always show at least their last two values. The classification still refers to the last 10 years.
- **Purchase timing in plain words [Decided].** The summary compares the latest quarter with the average since 2005 instead of giving a share of quarters. The method is behind "Wie wird das berechnet?". The cheap phases are the lowest fifth of the quarters within the chosen range, at least one.
- **Comparison chart [Decided].** The price and rate chart can show any of the six tile indicators. Prices and mortgage rate are the default.
- **Light and dark [Decided].** Visitors choose light or dark; until then the page follows the device. The choice is kept in the cookie `groundy_theme`, so that the server sends the right colours at once.

## Addendum after implementing 1b (2026-12-27)

- **Dropped:** the purchase timing curve by Kreistyp (owner's decision; the table of the 2024 district types is only available behind a captcha), business registrations, and insolvencies below state level (no nationwide source that answers without an account). Insolvencies are shown for federal states and Germany.
- **Unemployment:** there is no official rate for municipalities, so their pages show the district, labelled as such. District values of the current year are incomplete until the next yearly file; charts leave the gap open.
- **Inhabitants:** from 2024 on they are based on the 2022 census. The apparent fall in that year is not real, so the series is not classified and carries a note.
- **Cities that are their own district or state** appear once. Values of a higher level are never shown as those of the place.
- **Place pages** show one table row per level, because columns do not fit a phone.
