# Groundy 2a: Address, Map and Facilities – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Visitors enter an address and see it on a map with the disruptive facilities within 1 km and their distances.

**Architecture:** Addresses and facilities are fetched at runtime by the server through a new `LocationReader`, next to `MarketReader`. Pure functions in `src/domain` do all matching and measuring. Only the map runs in the browser, and it is the only part that contacts another host.

**Tech Stack:** as in 1b (Next.js 16.5.3, React 19, TypeScript 6.0.3, `zod`, `next-intl`, Vitest, Playwright). New dependency: `maplibre-gl` 6.23.1 (BSD-3-Clause).

**Spec:** `docs/superpowers/specs/2026-12-27-groundy-part-2-design.md`

## Result of the source check (2026-12-27)

- **Photon is fuzzy.** "Musterstraße 12, 24103 Kiel" (does not exist) returns Wilhelminenstraße 12 and Kieler Straße 12. "Leopoldstraße 5000 München" returns only the street, several times, once per postcode or segment. Shops appear as extra hits of the same house. The filters `layer=house`, `layer=street` and `bbox` work; the box still contains foreign places.
- **Overpass** answers facilities and town in one request (Munich main station: 0.4 s, 243 kB). An independent city carries its 8-digit key at level 6 (Kiel, Munich), a city state at level 4 (Berlin `11000000`, Hamburg `02000000`), Bremen at level 6 (`04011000`).
- **basemap.de** may be used under CC BY 4.0. Required next to the map: `© GeoBasis-DE / BKG (<year>) CC BY 4.0`, with `BKG` linked to `https://www.bkg.bund.de` and `CC BY 4.0` to `https://creativecommons.org/licenses/by/4.0/`. Ready styles exist in grey (`bm_web_gry`) and dark (`bm_web_drk`).
- **MapLibre** needs its worker file `maplibre-gl/dist/maplibre-gl-worker.mjs` from our own origin. The file has no further imports.

## Global Constraints

- `./nextjs-guardrails/bin/verify full` must pass. No change to guardrails, `.github/`, `lefthook.yml`, or any ESLint, Prettier, TypeScript, Vitest or Playwright configuration without the owner's approval. No test is deleted, skipped or weakened.
- `src/domain`, `src/sources` and `src/location` import nothing from `next` or `react`. Pages and components never import from `src/location`, `src/db` or `src/import`.
- Code, commits and docs in English. Interface texts in German, only in `web/messages/de.json`.
- Open sources only. The address search is replaceable: nothing outside `src/sources/photon.ts` knows Photon's format.
- Nothing location-related goes to disk, database or the app's logs. Errors carry a source name and a reason, never a URL, search text or coordinates.
- No overall grade, traffic light or recommendation. "Nicht gefunden" never appears without the hint that entries can be missing.
- The browser contacts exactly one other host: `https://sgx.geodatenzentrum.de`.
- No live requests in tests or CI. Fixtures are shortened real answers of public places.
- Requests to outside services send `User-Agent: location-lookup/1.0` and nothing personal.

## Review Focus

- An address that does not exist → similar streets are offered as similar, never opened as if they were the one entered. (Task 2)
- A house number that does not exist → the street opens and the page says that the number was not found. (Tasks 2 and 6)
- A long railway or road whose corner points are far away but which passes close by → distance to the line, not to the nearest corner. (Task 1)
- A shared link with changed text or coordinates, or outside Germany → no false precision, no error page. (Task 6)
- Overpass answers status 200 with a `remark` about a time-out and an incomplete list → "nicht verfügbar", never "nicht gefunden". (Task 3)

## File structure

| File | Responsibility |
|---|---|
| `web/src/domain/geo.ts` | Points, distances to points, lines and areas |
| `web/src/domain/facilities.ts` | From map objects to the rows of the list |
| `web/src/domain/address-query.ts` | Understanding the input, judging hits |
| `web/src/sources/photon.ts` | Address search: request and answer |
| `web/src/sources/overpass.ts` | Surroundings: request and answer |
| `web/src/location/request.ts` | Time limit, retry, load limits, short memory |
| `web/src/location/live-location-reader.ts` | `LocationReader` over the two sources |
| `web/src/read/location-reader.ts` | The interface and its types |
| `web/src/read/recorded-location-reader.ts` | The same with recorded answers |
| `web/src/app/location/page.tsx` | The address page |
| `web/src/app/load-location.ts` | Loading with the failure of each part caught |
| `web/src/app/map-worker/route.ts` | MapLibre's worker from our own origin |
| `web/src/components/location-map.tsx`, `map-style.ts` | The map |
| `web/src/components/facility-list.tsx` | The list |

---

### Task 1: Distances and facilities

**Files:**
- Create: `web/src/domain/geo.ts`, `web/src/domain/facilities.ts`
- Test: `web/src/domain/geo.test.ts`, `web/src/domain/facilities.test.ts`

**Interfaces – produces:**

```ts
// geo.ts
type LatLon = { lat: number; lon: number };
type Shape =
  | { type: "point"; at: LatLon }
  | { type: "line"; points: LatLon[] }
  | { type: "area"; outer: LatLon[][]; inner: LatLon[][] };
nearestPoint(from: LatLon, shape: Shape): { at: LatLon; metres: number }  // inside an area: metres 0, at = from
contains(shape: Shape, point: LatLon): boolean

// facilities.ts
const RADIUS_METRES = 1000;
const FACILITY_KINDS = ["railway", "motorway", "main_road", "fuel", "mall", "large_building"] as const;
type FacilityKind = (typeof FACILITY_KINDS)[number];
type MapObject = { kind: FacilityKind; name?: string; floors?: number; shape: Shape };
type FacilityRow = {
  kind: FacilityKind; metres: number; at: LatLon;
  name?: string; floors?: number;
  count: number | null;   // null for railway, motorway, main_road
  others: LatLon[];       // further objects, empty for the three line kinds
};
type Facilities = {
  found: FacilityRow[];                               // by distance
  missing: FacilityKind[];                            // in the order of FACILITY_KINDS
  own: { kind: "mall" | "large_building"; floors?: number }[];
};
facilitiesAround(point: LatLon, objects: MapObject[], options: { exact: boolean }): Facilities
```

**Decisions:**
- Local flat projection around `from` (1° latitude = 111,195 m, longitude times the cosine of the latitude). Within 1 km the error is far below the rounding.
- `metres` is rounded to 10. Objects farther than 1000 m before rounding are dropped.
- With `exact`, areas of kind `mall` or `large_building` that contain the point go to `own` and not into `found`. Without `exact` they count normally.
- A point object inside an area of the same kind is the same facility and counts once.
- The name of a row is that of its nearest object.

- [ ] **Step 1:** Write the geo tests, from the point `{lat: 50, lon: 10}`:

```ts
expect(nearestPoint(p, { type: "point", at: { lat: 50.001, lon: 10 } }).metres).toBeCloseTo(111.2, 0);
expect(nearestPoint(p, { type: "point", at: { lat: 50, lon: 10.001 } }).metres).toBeCloseTo(71.5, 0);
// corners 7 km away, the line passes 111 m north
const line = { type: "line", points: [{ lat: 50.001, lon: 9.9 }, { lat: 50.001, lon: 10.1 }] } as const;
expect(nearestPoint(p, line).metres).toBeCloseTo(111.2, 0);
expect(nearestPoint(p, line).at.lon).toBeCloseTo(10, 5);
```
  Also: a square of ±0.001° around the point gives 0 and `contains` true; the same square with an inner ring of ±0.0005° gives `contains` false and about 35.7 m (edge of the ring to the east).

- [ ] **Step 2:** Write the facilities tests: rows sorted by distance; 424 m shows as 420; an object at 1,001 m is dropped and its kind is in `missing`; two petrol stations give `count: 2` and one entry in `others`; three railway pieces give one row with `count: null` and `others: []`; a 9-floor building around the point gives `own: [{ kind: "large_building", floors: 9 }]` with `exact: true` and a row with 0 m with `exact: false`; a mall point inside a mall area counts once; no objects give six `missing`.
- [ ] **Step 3:** Run `pnpm vitest run src/domain/geo.test.ts src/domain/facilities.test.ts` in `web`. Expected: FAIL, modules not found.
- [ ] **Step 4:** Implement both files. **Step 5:** Run again. Expected: PASS.
- [ ] **Step 6:** Commit `feat: measure distances to facilities`.

---

### Task 2: Address search

**Files:**
- Create: `web/src/domain/address-query.ts`, `web/src/sources/photon.ts`, `web/test/fixtures/location/photon-*.json`
- Modify: `web/src/domain/place-query.ts`
- Test: `address-query.test.ts`, `photon.test.ts`, `place-query.test.ts`

**Interfaces – consumes:** `LatLon`, `normalise`, `parsePlaceQuery`, `PlaceHit`. **Produces:**

```ts
// address-query.ts
type Address = { street: string; houseNumber?: string; postalCode?: string; town: string; district?: string; state?: string; at: LatLon };
type AddressHit = Address & {
  precision: "house" | "street";
  missingNumber?: string;   // entered, but only the street was found
  matches: boolean;         // false: only similar to the input
};
const MAX_INPUT = 120;
parseAddressQuery(input: string): { postalCode?: string; houseNumber?: string; words: string[] } | null
judgeAddresses(input: string, found: Address[]): AddressHit[]
addressLabel(hit: AddressHit): string

// photon.ts
photonUrl(base: string, input: string): string
parsePhoton(body: string): Address[]            // throws on anything that is not a Photon answer

// place-query.ts
isWholePlace(input: string, hits: PlaceHit[]): boolean
splitState(input: string): { rest: string; state: string } | null
```

**Decisions:**
- `photonUrl`: `<base>?q=…&lang=de&limit=20&layer=house&layer=street&bbox=5.8,47.2,15.1,55.1`. `parsePhoton` keeps only `countrycode` `DE` with a street and a town.
- The house number is the last word starting with a digit that is not the postcode, joined with a single following letter ("12 a" → "12a"). So "Straße des 17. Juni 135" has the number 135. A following number after a hyphen belongs to it ("55-57").
- A found number equals the entered one if they are the same or the entered one is an end of a found range.
- `str`/`str.` at the end of a word equals `strasse`; spaces inside a street name do not matter ("Leopold Straße").
- `matches` is true if the street is in the input **and** every other word of the input belongs to the number, postcode, town, district or state of the hit, **and** an entered postcode is the same.
- If a house hit has another number than the entered one, it is similar, not matching. If no matching house exists, matching street hits get `missingNumber`.
- Duplicates: one hit per street, number, postcode and town. If any house matches, street hits are dropped. At most 10 hits, matching ones first.
- `addressLabel`: `Leopoldstraße 50, 80802 München`; with a missing number the entered one stays in the label, so that a shared link leads to the same result.
- `isWholePlace`: true for a postcode alone, or if for one hit the words of the input are the first words of its name, any remaining words being its district or state. "Musterstraße 12, 24103 Kiel" is false.
- `splitState`: if the last words are the name of one of the 16 states and words remain before it. "Sachsen" alone gives `null`.

- [ ] **Step 1:** Record the fixtures from the live service with public places, shortened to the used fields: `Leopoldstraße 50 80802 München`, `Leopoldstraße 5000 München`, `Musterstraße 12, 24103 Kiel`, `Hauptstraße 5 Neuenkirchen`, `Eiffelturm Paris`.
- [ ] **Step 2:** Write the tests:

```ts
test.each([
  ["Leopoldstraße 50, 80802 München", { postalCode: "80802", houseNumber: "50", words: ["leopoldstrasse", "muenchen"] }],
  ["Leopoldstr. 12 a München", { houseNumber: "12a", words: ["leopoldstrasse", "muenchen"] }],
  ["Straße des 17. Juni 135 Berlin", { houseNumber: "135", words: ["strasse", "des", "17", "juni", "berlin"] }],
  ["Holstenstraße Kiel", { words: ["holstenstrasse", "kiel"] }],
  ["%", null],
])("%s", (input, expected) => expect(parseAddressQuery(input)).toEqual(expected));
```
  And on the fixtures: Leopoldstraße 50 gives exactly one hit, `precision: "house"`, `matches: true`; 5000 gives only `precision: "street"`, all with `missingNumber: "5000"` and the label `Leopoldstraße 5000, 80802 München` among them; Musterstraße gives hits that all have `matches: false`; Neuenkirchen gives at least two matching hits with different postcodes; Eiffelturm gives none that matches. `parsePhoton` throws for an HTML page, for `{}` and for a feature with a text as coordinate.
  For places: `isWholePlace` is true for "Kiel", "24103", "24103 Kiel", false for "Musterstraße 12, 24103 Kiel" and "Kiel Holstenstraße". `splitState("Neuenkirchen Niedersachsen")` gives rest `neuenkirchen` and state `Niedersachsen`.
- [ ] **Step 3:** Run the three test files. Expected: FAIL. **Step 4:** Implement. **Step 5:** Run again. Expected: PASS.
- [ ] **Step 6:** Commit `feat: understand and judge addresses`.

---

### Task 3: Facilities and town from OpenStreetMap

**Files:**
- Create: `web/src/sources/overpass.ts`, `web/test/fixtures/location/overpass-*.json`
- Test: `web/src/sources/overpass.test.ts`

**Interfaces – consumes:** `LatLon`, `MapObject`, `RADIUS_METRES`. **Produces:**

```ts
type Surroundings = { townKey: string | null; objects: MapObject[] };
surroundingsQuery(point: LatLon): string
parseSurroundings(body: string): Surroundings   // throws on errors and incomplete answers
```

**Decisions:** the query, with `P` = latitude and longitude with 6 decimals:

```
[out:json][timeout:8];
is_in(P)->.a;
area.a["de:amtlicher_gemeindeschluessel"][admin_level~"^[4-8]$"]->.t;
.t out tags;
(way(around:1000,P)[railway~"^(rail|light_rail|subway)$"][!service];
 way(around:1000,P)[highway~"^(motorway|trunk|primary)$"];
 nwr(around:1000,P)[amenity=fuel];
 nwr(around:1000,P)[shop=mall];
 wr(around:1000,P)[building]["building:levels"~"^([89]|[1-9][0-9]+)([.][0-9]+)?$"];
 wr(around:1000,P)[building][height][!"building:levels"];);
out tags geom;
```

- `townKey` is the 8-digit key with the highest `admin_level`. Keys of 2, 3 or 5 digits are states, regions and districts.
- `tunnel` with any value except `no` and `building_passage` excludes railways and roads.
- `motorway`, or `trunk` with `motorroad=yes` → `motorway`; other `trunk` and `primary` → `main_road`. Name of a road: `ref`, else `name`. Railways have no name in the list.
- A building counts from 8 floors, or, without a number of floors, from 25 m. `height` is a number with an optional ` m`; anything else is ignored.
- An object can be mall and large building at once; it then counts in both kinds.
- Closed ways of fuel, mall and building are areas. Relations use the geometry of their `outer` and `inner` members, joined to rings.
- A `remark` containing `error` or `timed out` is an error, even with status 200.

- [ ] **Step 1:** Record two answers and shorten them to at most 40 objects each: `overpass-munich.json` (48.1402, 11.5600, near the main station: railway, subway tunnel, fuel, malls, tall buildings, relation) and `overpass-berlin.json` (52.5186, 13.3762).
- [ ] **Step 2:** Write the tests: town keys `09162000` and `11000000`; no object from a way with `tunnel=yes`; the petrol station `Agip` in Munich is a point; heights `"28.16"` and `"30 m"` count, `"21"` and `"hoch"` do not; 8 floors count, 7 do not; `trunk` with and without `motorroad`; a relation with an inner ring becomes an area with `inner`; an object without geometry is skipped. Errors: HTML page, `{}`, and a valid list with `"remark": "runtime error: Query timed out"` all throw. A point in the North Sea (`elements: []`) gives `{ townKey: null, objects: [] }`.
- [ ] **Step 3:** Run. Expected: FAIL. **Step 4:** Implement. **Step 5:** Run. Expected: PASS.
- [ ] **Step 6:** Commit `feat: read surroundings from OpenStreetMap`.

---

### Task 4: LocationReader

**Files:**
- Create: `web/src/location/request.ts`, `web/src/location/live-location-reader.ts`, `web/src/read/location-reader.ts`, `web/src/read/recorded-location-reader.ts`
- Modify: `web/src/read/index.ts`, `web/src/architecture.test.ts`, `.env.example`, `compose.yaml`
- Test: `request.test.ts`, `live-location-reader.test.ts`

**Interfaces – consumes:** Tasks 1 to 3. **Produces:**

```ts
// read/location-reader.ts
interface LocationReader {
  findAddresses(input: string): Promise<AddressHit[]>;
  /** Official key of the municipality, or null outside Germany. */
  getTownKey(point: LatLon): Promise<string | null>;
  getFacilities(point: LatLon, options: { exact: boolean }): Promise<Facilities>;
}
// read/index.ts
getLocationReader(): LocationReader

// location/request.ts
class SourceError extends Error {}   // "photon: HTTP status 504" and the like
createRequester(options: {
  source: string; fetch: typeof fetch; timeoutMs: number; retryDelayMs?: number;
  perSecond: number; perDay: number; maxWaiting: number; maxBytes: number; now?: () => number;
}): (url: string, init?: RequestInit) => Promise<string>
remember<T>(options: { ttlMs: number; max: number; now?: () => number }): (key: string, load: () => Promise<T>) => Promise<T>
```

**Decisions:**

| | Photon | Overpass |
|---|---|---|
| Time limit per attempt | 5 s | 10 s |
| Requests per second | 1 | 1 |
| Requests per day | 5,000 | 2,000 (1 GB at 500 kB each) |
| Waiting at most | 5 | 5 |
| Largest answer | 1 MB | 5 MB |

- One retry after 500 ms, only for no answer, 429 and 5xx. The limits count every attempt. Over a limit: `SourceError` at once.
- `remember` keeps results for 10 minutes, at most 200, in memory only. Simultaneous requests for the same key share one. Errors are not kept. `getTownKey` and `getFacilities` share one Overpass answer; its key is the point with 5 decimals.
- Overpass is asked with POST, so the point is not in a URL.
- Addresses of the services: `ADDRESS_SEARCH_URL` (default `https://photon.komoot.io/api/`) and `OVERPASS_URL` (default `https://overpass-api.de/api/interpreter`), in `.env.example` and passed on in `compose.yaml`. An empty value means the default.
- `MARKET_DATA=fixture` also selects `RecordedLocationReader`, so the Playwright configuration stays as it is. It parses the recorded files with the real adapters. An input or point without a recording: `findAddresses` gives `[]`; `Störungsweg 1` and every point without a recording throw a `SourceError`. That is how the tests reach failures.
- The architecture test treats `location` like `db`: forbidden for `app` and `components`, itself free of Next.js and React.

- [ ] **Step 1:** Write `request.test.ts` with a fake `fetch` and clock: 504 then 200 succeeds with two calls; 504 twice fails; 400 fails after one call; a hanging answer ends after `timeoutMs`; the sixth waiting request fails at once; the request after `perDay` fails and succeeds the next day; more than `maxBytes` fails; no error message contains the URL, `Leopold` or `48.1`; `User-Agent` is `location-lookup/1.0`. For `remember`: two parallel calls load once, a failure is loaded again, an entry expires after `ttlMs`, the 201st removes the oldest.
- [ ] **Step 2:** Write `live-location-reader.test.ts`: `getTownKey` and `getFacilities` for the same point cause one request; `findAddresses` returns judged hits.
- [ ] **Step 3:** Extend `architecture.test.ts`. **Step 4:** Run `pnpm vitest run`. Expected: FAIL for the new tests only.
- [ ] **Step 5:** Implement. **Step 6:** Run again. Expected: PASS.
- [ ] **Step 7:** Commit `feat: fetch addresses and surroundings at runtime`.

---

### Task 5: One search for towns and addresses

**Files:**
- Modify: `web/src/app/search/page.tsx`, `web/src/components/place-search.tsx`, `web/src/app/globals.css`, `web/messages/de.json`, `web/e2e/search.spec.ts`
- Create: `web/src/app/location/href.ts`
- Test: `web/src/app/location/href.test.ts`, `web/e2e/search.spec.ts`

**Interfaces – consumes:** `getLocationReader`, `isWholePlace`, `splitState`, `addressLabel`. **Produces:**

```ts
locationHref(at: LatLon, address?: string): string   // /location?lat=48.16123&lon=11.58612&address=…, 5 decimals
parseLocation(params: Record<string, string | string[] | undefined>): { at: LatLon; address?: string } | null
```

**Decisions:**
- Flow: read towns. If `isWholePlace`, everything stays as today and no address service is asked. Otherwise, without town hits, try `splitState` and keep the hits of that state. Then ask for addresses. For town hits that came only from a postcode inside a longer input, the town is still listed, but never opened automatically.
- Exactly one matching address and no town whose name was entered → redirect to `locationHref`. All other cases → list.
- The list has up to three groups with headings `Orte`, `Adressen` and `Ähnliche Adressen`. Similar ones are never opened automatically. Empty groups are left out.
- `parseLocation` gives `null` unless both are finite numbers within 47.2–55.1 and 5.8–15.1. The address is cut to 120 characters.
- Texts: label `Ort, Postleitzahl oder Adresse`; nothing found `Nichts gefunden. Bitte Schreibweise prüfen.`; address service down `Adressen können derzeit nicht gesucht werden.`; source `Adressen: © OpenStreetMap-Mitwirkende (ODbL)`.
- `/search` becomes `noindex`. The existing `console.error` calls for places log only `error.message`.
- Existing tests keep their meaning; only the changed label and message are replaced in them.

- [ ] **Step 1:** Write `href.test.ts`: round trip with umlauts and `&`; `null` for `lat=abc`, `lat=NaN`, `lat=`, missing `lon`, Paris (48.85, 2.35) and `lat=1e999`; the first of repeated values counts.
- [ ] **Step 2:** Write the browser tests: `Leopoldstraße 50, 80802 München` opens `/location` with the address in the link; `Musterstraße 12, 24103 Kiel` stays on the search page, lists `Kiel, Landeshauptstadt` under `Orte` and others under `Ähnliche Adressen`; `Hauptstraße 5 Neuenkirchen` lists several addresses with postcode, town and state; `80331` still leads straight to Munich; `Störungsweg 1` shows the address message with status 200; the search works without JavaScript.
- [ ] **Step 3:** Run `pnpm vitest run src/app` and `pnpm exec playwright test search`. Expected: FAIL. **Step 4:** Implement. **Step 5:** Run again. Expected: PASS.
- [ ] **Step 6:** Commit `feat: search towns and addresses together`.

---

### Task 6: Address page with the list

**Files:**
- Create: `web/src/app/location/page.tsx`, `web/src/app/load-location.ts`, `web/src/components/facility-list.tsx`
- Modify: `web/src/app/globals.css`, `web/messages/de.json`
- Test: `web/e2e/location.spec.ts`

**Interfaces – consumes:** `parseLocation`, `getLocationReader`, `loadPlace`. **Produces:**

```ts
// load-location.ts; undefined = source not available
type Precision = "house" | "street" | "map" | "unknown";
type Located = { heading: string | null; precision: Precision; missingNumber?: string };
locate(at: LatLon, address?: string): Promise<Located>
loadTownKey(at: LatLon): Promise<string | null | undefined>
loadFacilities(at: LatLon, exact: boolean): Promise<Facilities | undefined>
```

**Decisions:**
- `locate` without an address: `precision: "map"`. With one: it searches again and takes the matching hit within 50 m of the point. None, or the service is down: `unknown`, with the text of the link as heading, shown as plain text. The precision never comes from the link.
- Heading: the address; for `map` `Gewählter Punkt in <Ort>`, or `Gewählter Punkt` if the town is unknown.
- Precision line: `Lage: auf die Hausnummer genau`, `Lage: nur auf die Straße genau. Entfernungen sind ab dem markierten Punkt gemessen.`, `Lage: auf der Karte gewählt`, `Lage: Genauigkeit unbekannt`. With a missing number also `Hausnummer <n> nicht gefunden.`
- Town link: `Zahlen zum Ort: <Name>` to `/places/<key>`. No link if the key is not in our register. `null` as key shows `Dieser Punkt liegt außerhalb Deutschlands.` instead of the list.
- List title `Im Umkreis von 1 km`. Names: `Bahnstrecke`, `Autobahn`, `Hauptstraße`, `Tankstelle`, `Einkaufszentrum`, `Großes Gebäude`. A road adds its name, a building `(9 Etagen)`, a count above 1 ` · <n> gefunden`. Below 10 m the distance is `unter 10 m`.
- Found rows carry the numbers 1 to n. Missing kinds follow with `–` and `nicht gefunden`.
- Hint under the list: `Quelle: © OpenStreetMap-Mitwirkende (ODbL). Einträge können fehlen, besonders die Zahl der Etagen von Gebäuden.`
- `own` shows `Das Gebäude selbst hat 9 Etagen.`, without a number `Das Gebäude selbst ist ein großes Gebäude.`, for a mall `Die Adresse liegt in einem Einkaufszentrum.`
- Heading, town link and list load independently. Bad or missing coordinates give 404. The page is `noindex`.
- Layout A: a place for the map between the precision line and the list; Task 7 fills it. No heading for the environment, that is 2b.

- [ ] **Step 1:** Write the browser tests: the Munich address shows heading, precision, town link to `/places/09162000`, numbered rows by distance and at least one `nicht gefunden` with the hint; number 5000 shows both sentences; a link with address `Schloss Traumblick` and valid coordinates shows `Genauigkeit unbekannt`; `<script>` in the address appears as text; a point without a recording shows `Daten derzeit nicht verfügbar`, never `nicht gefunden`, and keeps the heading; `/location`, `?lat=x&lon=y` and Paris give 404; `robots` contains `noindex`; no sideways scrolling at 320 px; usable without JavaScript.
- [ ] **Step 2:** Run `pnpm exec playwright test location`. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** Commit `feat: add address page with facilities`.

---

### Task 7: Map

**Files:**
- Create: `web/src/components/location-map.tsx`, `web/src/components/map-style.ts`, `web/src/app/map-worker/route.ts`
- Modify: `web/package.json`, `pnpm-lock.yaml`, `web/src/proxy.ts`, `web/src/app/location/page.tsx`, `web/src/app/globals.css`, `web/messages/de.json`
- Test: `web/e2e/map.spec.ts`, `web/e2e/security.spec.ts`

**Interfaces – consumes:** `Facilities`, `LatLon`, `locationHref`, `useDarkMode`. **Produces:**

```ts
// map-style.ts
const MAP_HOST = "https://sgx.geodatenzentrum.de";
styleUrl(dark: boolean): string   // …/gdz_basemapde_vektor/styles/bm_web_gry.json or bm_web_drk.json
circle(center: LatLon, metres: number): LatLon[]   // 64 corners, closed
// location-map.tsx, a client component
LocationMap(props: { at: LatLon; facilities?: FacilityRow[] })
```

**Decisions:**
- Policy, for the whole site because in-app navigation keeps the first page's policy: add `connect-src 'self' https://sgx.geodatenzentrum.de`, `img-src 'self' data: blob: https://sgx.geodatenzentrum.de`, `worker-src 'self'`. `script-src` stays unchanged.
- `/map-worker` serves `maplibre-gl/dist/maplibre-gl-worker.mjs` as `text/javascript`, static, with a comment that it is intentionally public. The map calls `setWorkerUrl("/map-worker")`. The route takes no input.
- The map library is loaded only on the address page and only in the browser.
- The first view shows the whole circle. Marker for the property, circle of 1 km, one numbered marker per found row at its nearest point, small dots for `others`. Numbers equal those of the list.
- The map appears without waiting for the facilities; their markers are added when they arrive. It follows the light and dark choice.
- `cooperativeGestures` is on: one finger scrolls the page. German texts: `Zum Verschieben zwei Finger verwenden`, `Zum Zoomen Strg gedrückt halten und scrollen`, `Zum Zoomen ⌘ gedrückt halten und scrollen`. No rotation or tilting.
- A tap sets a preview marker and shows the button `Umgebung dieses Punktes anzeigen`, which opens `locationHref(point)`. A tap alone never leaves the page.
- Under the map, always visible: the attribution of the source check, and `Die Karte wird direkt vom Bundesamt für Kartographie und Geodäsie geladen. Dabei werden Ihre IP-Adresse und der Kartenausschnitt übertragen.`
- If style, tiles or WebGL fail: `Die Karte kann derzeit nicht angezeigt werden.` in place of the map.
- For screen readers the map is one labelled region that points to the list; markers are hidden from them. Zoom buttons and the point button work by keyboard.

- [ ] **Step 1:** Write unit tests in `map-style.test.ts`: every corner of `circle({ lat: 48.14, lon: 11.56 }, 1000)` is 1000 m ± 2 m from the centre by `nearestPoint`; the first equals the last.
- [ ] **Step 2:** Write `map.spec.ts`. `page.route` answers the map host with an empty style (`{ version: 8, sources: {}, layers: [] }`), so no test contacts it. Tests: the canvas is visible and as many numbered markers as numbered rows; attribution links and the notice are there; a tap shows the button, which leads to a link without `address`; with the host blocked the message appears and the list stays; dark mode asks for `bm_web_drk`; after a click from the search page the map still loads; at 390 px one finger scrolls the page past the map.
- [ ] **Step 3:** Extend `security.spec.ts`: the three new directives are exactly as above; `/location` contacts the map host and no other; all pages tested so far still contact none; `/map-worker` answers 200 with `text/javascript`.
- [ ] **Step 4:** Run both. Expected: FAIL. **Step 5:** `pnpm --dir web add maplibre-gl@6.23.1`, then implement. **Step 6:** Run again. Expected: PASS.
- [ ] **Step 7:** Commit `feat: add map to the address page`.

---

### Task 8: Acceptance

**Files:** Modify `README.md`, the spec (addendum after 2a).

- [ ] **Step 1:** README: address search and map, both environment variables, the limits of the public servers and that they must be replaced before a larger launch, the attribution of basemap.de and OpenStreetMap, the one exception to "no third-party requests".
- [ ] **Step 2:** Spec addendum: what turned out differently.
- [ ] **Step 3:** Rebuild and start the web container with `compose.yaml` and the local `compose.phone.yaml`. This removes the temporary mockup pages. Do not commit `compose.phone.yaml`.
- [ ] **Step 4:** With the live services, look at one public address in each of the 16 states, among them Berlin, Hamburg and Bremen, one village and one street without a number. At most one request per second. Check town link, distances against the map, and light and dark, at 390 px and at desktop width. The owner looks at it on the phone.
- [ ] **Step 5:** Search the container's log and the database for the addresses and coordinates used in Step 4. Expected: none.
- [ ] **Step 6:** Set `OVERPASS_URL` and `ADDRESS_SEARCH_URL` to `http://127.0.0.1:9/` once: town search, heading and map still work and the affected parts say so. Reset them.
- [ ] **Step 7:** Run `./nextjs-guardrails/bin/verify full`. Expected: all checks passed.
- [ ] **Step 8:** Commit `docs: describe address search and map`, then a code review and a pull request. The owner merges.
