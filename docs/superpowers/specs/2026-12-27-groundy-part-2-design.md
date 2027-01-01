# Groundy part 2: location and surroundings

As of 2026-12-27 · Status: approved on 2026-12-27
Basis: `docs/BRIEF.md`, the design of part 1 and the conversation about part 2.

Markers: **[Decided]** = said or confirmed by the owner. **[Accepted]** = proposed in the conversation and accepted with the overall summary. **[Call]** = settled in this document and not discussed; may be corrected.

Texts of the user interface are quoted in German, because that is the language of the interface.

## 1. Intent

A buyer has found a property and wants to know what its surroundings are like before spending time on a viewing. Part 1 answers "is it a good time, and how is the town doing?". Part 2 answers "what is around this address?".

The owner looks at **one property at a time** **[Decided]**.

### Goals
- Enter an address, see a map with a 300 m circle, the disruptive facilities in it, and the sun, precipitation, wind and noise there.
- Every value names its source. Every gap in the data is visible as a gap.

### Not included
- Comparing or saving properties, accounts, subscriptions
- Land values and market prices (Bodenrichtwerte, Sprengnetter)
- Refugee accommodation as a location factor (dropped permanently in part 1)
- Crime and news
- Positive facilities such as schools or shops

### What would be a failure
- An overall grade, a traffic light or a recommendation.
- Missing data that reads like good news: "not mapped" shown as quiet, "not found" shown as proof of absence.
- A result for a street or a guessed point that looks exact to the house number.
- An address searched by a visitor in our database or in the app's logs.

## 2. What users see

### Finding the property
- The existing search box takes towns, postcodes and addresses **[Accepted]**.
- An input that is exactly a town name or a postcode, optionally with its state, is answered from our own register, as today, without asking the address service. Every other input asks both; the result page lists towns and addresses in two labelled groups. **[Call]**
- Today a full address such as "Musterstraße 12, 24103 Kiel" is redirected to the town, because the search only looks at the postcode. That redirect has to change: it applies only if the whole input was understood as a town.
- If the address service is down, towns are still found and the page says that addresses cannot be searched at the moment.
- Several address hits: the visitor chooses, each hit shows postcode, town and state. One is never picked silently.
- Hits outside Germany are left out.
- A street without a house number works. So does clicking or tapping the map, which moves the point there **[Accepted]**.
- The page states the precision: "auf die Hausnummer genau", "nur auf die Straße genau" or "auf der Karte gewählt". If a house number was entered but only the street was found, the page says so. Distances are then measured from the point shown.
- A point chosen on the map is headed "Gewählter Punkt in Kiel". No nearby address is guessed for it. **[Call]**

### The address page
Layout A, "map first" **[Decided]**:

```
[Musterstraße 12, 24103 Kiel        ] [Suchen]
Musterstraße 12, Kiel
Lage: auf die Hausnummer genau · Zahlen zur Stadt Kiel
+--------------------------------------------------+
|            map, 300 m circle, numbers            |
+--------------------------------------------------+
Im Umkreis von 300 m         Umwelt
(1) Bahnstrecke      120 m   [Sonne] [Niederschlag]
(2) Tankstelle       210 m   [Wind]  [Lärm Schiene]
(3) Hauptstraße B 76 280 m   [Lärm Straße]
 –  Autobahn  nicht gefunden
Quelle: © OpenStreetMap-Mitwirkende. Einträge können fehlen.
```

On a phone the parts follow one another: map, list, environment tiles. The map must not trap scrolling with one finger **[Call]**.

"Zahlen zur Stadt Kiel" leads to the town page of part 1.

### Facilities within 300 m

The radius was 1 km at first. After using 2a the owner found that too large and chose 500 m, and on 2027-01-01 300 m **[Decided]**.

| Kind | What counts |
|---|---|
| Bahnstrecke | Railway, S-Bahn, Stadtbahn and underground lines, wherever they run above ground. No trams, tunnels, sidings or disused tracks. OSM does not separate S-Bahn from Stadtbahn reliably (`light_rail`), so both count: a missing busy line would be worse than one too many. |
| Autobahn | Motorways and motorway-like roads, without tunnels |
| Hauptstraße | Bundesstraßen and similar main roads (OSM `trunk` and `primary`), without tunnels |
| Tankstelle | Petrol stations. Pure charging stations do not count. |
| Einkaufszentrum | Shopping centres (OSM `shop=mall`), not single supermarkets |
| Großes Gebäude | 8 or more floors, or 25 m or higher if only the height is known |

Eight floors and the exclusion of trams and tunnels are **[Accepted]**; the exact OSM tags, sidings and 25 m are **[Call]**. An OSM `trunk` that is signed or built as a motorway-like road counts once, as Autobahn if tagged `motorroad=yes`, otherwise as Hauptstraße.

- Each kind is one row: nearest distance and, where it makes sense, the number found. For lines (rail, roads) the name replaces the number, because OSM splits one road into many pieces.
- Rows are sorted by distance, kinds without a hit come last with "nicht gefunden" **[Accepted]**.
- Distance is the straight line from the point to the nearest part of the object, not to its centre. Displayed distances are rounded to 10 m **[Call]**.
- The numbers in the list match the numbers on the map. The map marks the nearest object of each kind; further ones are shown without a number **[Call]**.
- If the location is exact to the house number and the point lies inside a large building or shopping centre, that building is not listed as a neighbour. The page says "Das Gebäude selbst hat 9 Etagen" instead. For less exact locations it counts normally. **[Call]**
- The hint that entries can be missing is always visible, for buildings with the addition that the number of floors is often not recorded.

### Environment
- **Sonne** (global radiation, kWh/m² per year), **Niederschlag** (mm per year), **Wind** (mean speed 10 m above ground, m/s). Long-term averages, each with the average for Germany **[Accepted]**. The tile names the reference period and the size of the grid cell, so that nobody expects a value per house.
- **Lärm Schiene** and **Lärm Straße**: the official level band for the whole day (LDEN) and for the night (LNight).
- Three different states must stay distinguishable:
  - a level band, for example "55–59 dB",
  - "nicht kartiert": the official map has no value here, with the explanation that this does not mean quiet,
  - "nicht verfügbar": the source did not answer.
- Noise is available for **all 16 federal states [Decided]**.
- Neutral wording. No judgement of good or bad.

## 3. Approaches

| | 1: open sources only | 2: Google for address and map | 3: own copy of OpenStreetMap |
|---|---|---|---|
| Advantage | no account, no billing, own map design | best address search, familiar map | independent of public servers |
| Disadvantage | gaps in house numbers, public servers without guarantee | billing account, consent prompt, storage limits, still needs OSM for tracks and roads | large import and upkeep |

**[Decided]: 1**, with a replaceable address search.

### Stored or fetched at runtime
The owner asked for this to be weighed for each kind of data and expects runtime for location data **[Decided]**.

| Data | Decision | Reason |
|---|---|---|
| Address, facilities, noise, map tiles | runtime | huge as a whole, tiny per address |
| Sun, precipitation, wind | stored | a few small grids that change about once in ten years; no useful point query exists |

## 4. Data sources (checked on 2026-12-27)

| Data | Source | State of the check |
|---|---|---|
| Address search | Photon, `photon.komoot.io/api`, from OSM | tested. Returns `type` house or street, postcode, town, state. An unknown house number falls back to the street without saying so. One building can appear several times, as shops in it. For a street that does not exist it returns similar ones; these must be offered as similar, never opened as the one entered. |
| Town of a point | Overpass `is_in` with `de:amtlicher_gemeindeschluessel` | tested, 0.3 s. Gives the 8-digit key at level 8, or level 6 for independent cities (Kiel). Lookup in our own register by this key. Berlin, Hamburg and Bremen tested as well. |
| Facilities | Overpass, `overpass-api.de` | tested, 0.1 to 0.5 s for a 1 km circle, up to 530 kB. Rejected a request with a faked browser user agent (406). Users should stay below about 10,000 requests and 1 GB per day. |
| Map | basemap.de vector tiles, `sgx.geodatenzentrum.de` | style, tiles, icons and fonts come from this one host, cross-origin access is allowed. Attribution is contained in the style. Licence: CC BY 4.0 with a prescribed attribution. |
| Sun | DWD, global radiation 1991–2020, 1 km grid | downloaded, 0.7 MB packed |
| Precipitation | DWD, 1991–2020, 1 km grid, file `_17` (year) | downloaded, 0.6 MB packed |
| Wind | DWD, 10 m above ground, 200 m grid | downloaded, 4 MB packed, 72 MB as text. Reference period to be read from its description. |
| Road and rail noise | Umweltbundesamt (UBA), `datahub.uba.de/server/rest/services/VeLa/LK/MapServer`, nationwide. LDEN and LNight for main roads (4110, 4120), roads in cities (4210, 4220), main railways (5110, 5120), rail in cities (5210, 5220) | road LDEN layers queried in all 16 states, each with level bands near the test point. 0.1 to 16 s, with timeouts at 12 s while four queries ran at once. Rail and LNight layers exist but were not queried successfully yet. Licence not stated in the service. |
| Rail noise, substitute | Eisenbahn-Bundesamt, WMS `geoinformation.eisenbahn-bundesamt.de/wms/isophonen` | map images only, no point query. Datenlizenz Deutschland, attribution. |
| Road noise, substitute for Bavaria | Bayerisches Landesamt für Umwelt, WMS `www.lfu.bayern.de/gdi/wms/laerm/hauptverkehrsstrassen` and `.../ballungsraeume` | point query works, 0.15 s, exact decibel value |

The DWD grids use Gauß-Krüger zone 3 (Potsdam datum), so points have to be converted before reading. The headers of the files differ.

**Terms:** Photon and Overpass are shared public servers without a guarantee. They suit the current use. Before publication to a larger audience they must be replaced by a paid or own service; therefore their addresses are configuration.

## 5. Structure

The boundaries of part 1 stay: sources, import, domain logic and the user interface, with the user interface reading only through a read interface.

- **`LocationReader`**, next to `MarketReader`: find addresses, label and precision of a location, town of a point, facilities around a point, climate at a point, noise at a point. Every method can fail on its own.
- **Address search behind an interface of its own [Decided]**, so that another provider can be configured without touching pages. Nothing outside the adapter knows Photon's format.
- **One adapter per source**, with answers checked at the boundary as in part 1.
- **Domain logic as pure functions:** distance from a point to a line or area, assignment of OSM tags to the kinds above, grouping and sorting, reading a grid cell, coordinate conversion.
- **Climate grids** are loaded by a separate, repeatable command like `market:regions`. How they are stored (table or compact file) is left to the builder. **[Call]** They do not go into `market.observation`: those rows are time series per region, not per point.
- **The map** is the only part running in the browser. Everything else is rendered on the server and loads in independent sections, as in part 1.
- **Without the map everything remains usable:** the list holds the same information as text.

### Noise
- One adapter for the nationwide UBA service. For each kind (road, rail) and period (LDEN, LNight) it asks the layer for main routes and the layer for cities and takes the **higher** band if both answer. **[Call]**
- If one of the two layers fails, the result is "nicht verfügbar", not the value of the other one, because it could be too low.
- The bands are read from the service's category (`Lden5559` means 55–59 dB). An unknown category is an error, never a guess.
- The service was slow at times. The noise tiles therefore load last and on their own, with a longer time limit than the rest.
- The first task of plan 2b settles the licence, the speed and the rail and LNight layers. If the licence or the reliability is not good enough, the substitutes are used: the state services, starting with **Bavaria [Decided]**, and the images of the Eisenbahn-Bundesamt for rail.

### Failures and load
- Each request has a time limit. One retry at most, because a visitor is waiting **[Call]**. The download helper of the import (three attempts, 30 s each) is not suitable for this.
- The facility service also supplies the town of a point. If it fails, both the facilities and the town link are missing; the address and the map stay.
- A failed source affects only its section, which then says "nicht verfügbar".
- Results may be kept in memory for a few minutes, so that reloading does not query again. Nothing location-related is written to disk or database **[Accepted: addresses are not saved]**.
- Requests to Photon and Overpass are limited for the whole app, so that the shared servers' limits are kept.
- Address search runs on submit, not on every key press **[Call]**, which spares Photon.

## 6. Security and data protection

- Groundy's server queries address, facility and noise services, so these do not see the visitor's device **[Accepted]**. They do see the address or point.
- The map loads in the browser. The Federal Agency for Cartography and Geodesy, which runs the map server, sees the visitor's IP address and the area shown. This belongs in the privacy policy **[Accepted]**.
- This **replaces the rule of parts 1a and 1b "no third-party requests from the browser"** with exactly one exception: the map host. The Content Security Policy allows that host only for what the map needs (`connect-src`, `img-src`, and a worker from our own origin). In-app navigation keeps the policy of the first page loaded, so the exception applies to the whole site or the address page is opened with a full page load.
- **A shared link contains the address and the point [Decided].** So the recipient sees the same page. The precision is never taken from the link, because anyone can edit it: the server looks the address up again. If that is not possible or does not match the point, the page shows the point with "Genauigkeit unbekannt".
- The page is marked `noindex`. The app writes neither search text nor coordinates to its own logs, including request addresses inside error objects. An access log of a later hosting environment is beyond the app; switching it off or shortening it belongs to the publication.
- 2a shows a short notice at the map that it is loaded from the Federal Agency for Cartography and Geodesy. The full privacy policy remains part of the launch, as set in part 1. **[Call]**
- Coordinates from the address bar are checked: valid numbers, inside Germany. Search text is limited in length. Only configured hosts are contacted, never a URL built from user input.
- Requests to outside services use a neutral client name without personal details.
- Texts from OSM are shown as text only, never as HTML.

## 7. Stages

Two plans, each usable on its own **[Accepted]**.

- **2a: address search, map, facilities.** Without environment tiles; the area is not shown rather than shown empty.
- **2b: sun, precipitation, wind, rail and road noise.** The nationwide service makes connecting 16 separate states unnecessary, provided its licence allows the use.

## 8. Tests

- Domain logic: distances and coordinate conversion against values calculated by hand or published reference points.
- Adapters: stored, shortened real answers, including errors, empty answers and an HTML error page with status 200. No live requests in CI.
- Browser tests with recorded data: address with one hit, several hits, street only, no hit, failed facility service, failed map.
- Content Security Policy: the map host is allowed, any other host is not.
- Accessibility: the page can be used by keyboard and without seeing the map.
- Every route handler has a test for unauthorised access or a comment that it is intentionally public (rule of the repository).

## 9. Part 2 is finished when

**2a**
- an address in any federal state leads to a page with map, 300 m circle and all six kinds of facilities, each with a distance or "nicht gefunden",
- the precision of the location is stated in all three cases,
- the town link leads to the right municipality, including independent cities and city states,
- the failure of any one service leaves the rest of the page usable,
- no address or coordinate appears in the database or the app's logs.

**2b**
- the three climate values match the DWD grid cell at the point,
- rail and road noise distinguish level band, "nicht kartiert" and "nicht verfügbar",
- road noise works in all 16 federal states.

`./nextjs-guardrails/bin/verify full` passes for both.

## 10. Left to the builder

Map library, map style details within Groundy's light and dark colours, storage format of the grids, time limits, cache duration, request limits, URL scheme, wording of the hints.

## 11. Open

- Licence of the UBA noise service: not stated by the service. To be confirmed by the UBA before publication, see section 13.
- Settled: reference period of the wind grid, see section 13.

## 12. Addendum after 2a (2026-12-27)

What turned out differently while building address search, map and facilities:

- **Overpass and relations.** With `out tags geom` the outlines of relations are missing, so every building with a courtyard would have been left out without notice. Relations are fetched with `out geom`.
- **Heights.** The query leaves out buildings below 25 m itself. For the centre of Berlin the answer shrank from 2.5 MB to 0.5 MB.
- **Factory and military tracks** (`usage=industrial`, `usage=military`) do not count as Bahnstrecke, for the same reason as sidings.
- **Several entries for one address.** Photon has a building and the shops in it as separate entries some metres apart. When a shared link is opened, the entry closest to its point counts. Without this, some links would lose their precision.
- **Own building.** If the address lies in a large building or shopping centre and there is no further one, the kind still appears as "nicht gefunden" below the sentence about the own building.
- **Without JavaScript** the address page is sent in one piece, without a map. The other pages of the app still need JavaScript for their sections, as before.
- **Overpass refuses requests at times** (status 429), once in 14 requests during the check of all 16 states. The page then says "Daten derzeit nicht verfügbar"; the app asks once more after two seconds.
- **Streets that are squares.** Photon knows some squares only through their houses. Without a house number, these are listed as similar addresses.
- **Long streets.** Which stretch of a street Photon returns depends on the wording. A link to a street therefore counts as confirmed if the street is found within 500 m of the point; for a house number it is 50 m.
- **Same address in several villages.** Merged municipalities can have a Dorfstraße 5 in more than one village. Entries count as one address only if they are close together (500 m for houses, 1 km between the pieces of a street); otherwise the visitor chooses.
- **Points without a known town.** If OpenStreetMap only knows the district of a point, the facilities are shown without a link to the town. "Außerhalb Deutschlands" appears only if there is no German key at all.

## 13. Addendum for 2b (2026-12-27)

What was decided or turned out differently for sun, precipitation, wind and noise:

- **Current years instead of long-term grids.** The ready-made grids cover 1991–2020 (sun, precipitation) and 1981–2000 (wind). The owner wants current data **[Decided]**. All three values are now the mean of the last ten complete years, calculated by us **[Call]**. A single year swings too much: Munich had 1,173 mm of precipitation in 2024 and 755 mm in 2025.
- **Another source for wind.** HOSTRADA, hourly, 1 km cells with an effective resolution of about 3 km instead of 200 m. Its values are not comparable with the old map, so the page does not mention a change.
- **Gaps on the coast.** HOSTRADA has no value for 0.6 % of the land cells, among them the centre of Kiel. The closest cell within 1.5 km is used, and the page says so.
- **One request for each noise layer.** A combined request is not faster and would lose all levels at once. The time limit is 25 seconds without a second attempt; without JavaScript the page waits 8 seconds at most.
- **Age of the noise maps.** They are renewed every five years, last in 2022, and are the newest there are.
- **Gaps in the noise maps** also occur in the middle of mapped areas, for example at Munich main station. Day and night can differ in whether they are mapped.
- **Licence of the noise maps.** The service states none. GeoNutzV, which allows free use with attribution, probably applies.
- **Points inside buildings.** The noise maps often seem to leave out buildings, while the point of an address is inside one. In the check of all 16 states, 2 of 16 addresses beside main roads therefore looked unmapped. If neither layer has a value at the point, the app asks again within 10 m and shows the highest band there, labelled as such **[Decided]**. If that second request fails, the result is "nicht verfügbar". Such a point can take up to twice the time limit.
