# Groundy

Groundy brings together data for people who want to buy property in Germany. The first release shows how hard a typical mortgage instalment is to bear compared with the past, along with mortgage rates, house prices, inflation and other indicators over time. Any German municipality can be found by name or postcode and shows its figures next to those of its district, federal state and Germany. An address leads to a map with everything disruptive within 300 m, such as railways, main roads and petrol stations, and its distance, along with sun, precipitation, wind and the official noise levels there.

Groundy is not investment or purchase advice.

The user interface is in German. Code, documentation and everything else technical is in English.

## Requirements

- Docker with Compose
- Node 24.24 and pnpm 12.31, most easily through [mise](https://mise.jdx.dev)

After cloning:

```bash
git submodule update --init nextjs-guardrails
pnpm install
cp .env.example .env   # then replace both passwords, also inside the URLs
```

## Start

Everything in containers:

```bash
docker compose up --build -d --wait
docker compose run --rm migrate
docker compose run --rm regions   # places and postcodes, must come before the import
docker compose run --rm import
docker compose run --rm climate   # sun, precipitation and wind; loads 23 GB the first time
```

The page is then available at <http://127.0.0.1:3000>.

For development, with only the database in a container:

```bash
docker compose up -d --wait db
cd web
pnpm db:migrate
pnpm market:regions
pnpm market:import
pnpm market:climate   # loads 23 GB the first time
pnpm dev
```

Without a database, using recorded data (`DATABASE_READ_URL` must be empty for this):

```bash
cd web
DATABASE_READ_URL= MARKET_DATA=fixture pnpm dev
```

The passwords take effect when the database starts for the first time. If you change them in `.env` later, also change them in PostgreSQL or recreate the volume. Recreating it deletes the stored data, including earlier versions of revised values.

## Import

`pnpm market:regions` loads all municipalities, districts and federal states with their postcodes. Run it before the first import and about once a quarter, when the official register appears. It refuses a register in which more than 5 % of the places are missing.

`pnpm market:import` fetches all series, checks them, and calculates inflation and the affordability index. `--source` limits the run to `ecb`, `bundesbank`, `eurostat`, `destatis` or `labour_agency`. The first run takes about two minutes because of the regional figures.

- You can repeat the command as often as you like. Unchanged values add no rows, a revised value adds one.
- Implausible or incomplete deliveries are rejected and the last good values stay visible. The reason is stored in `market.import_run`.
- The exit code is 1 if a source could not be imported completely.
- For daily updates, let any scheduler start the command or the `import` container. None is set up yet.
- The numbers of inhabitants come as one file per year. When Destatis publishes a new edition, add its year to `EDITIONS` in `web/src/sources/regional-catalogue.ts`.
- Regions that a source knows but the register does not are left out and named in the log.

## Climate

`pnpm market:climate` loads sun, precipitation and wind of the last ten complete years from the German weather service (DWD) and stores their mean for cells of 1 km. Run it **once a year at the end of January**, when the data of the year before is complete. Without it, everything else works and the three tiles say that there is no data.

- The first run takes about a quarter of an hour, because wind is only published for every hour: 200 MB for each month. Later runs load only the new year, about 2.5 GB. Only the yearly means are kept.
- Every finished year is stored at once. After an interruption, start the command again.
- The new mean appears only when all ten years are there for all three. Until then the old one stays visible.
- The wind grid ends just before the coast in places. The page then uses the closest cell within 1.5 km and says so.

## Overview and details

The first page, the page of a town and the page of an address show the same overview: grouped figures, each marked as rather favourable, rather unfavourable or neutral for a buyer. The groups are closed at first, only the overall indication is always open. The help icon of a figure unfolds its trend and the reason; the details show the same text. Each group has a result, and the overall indication follows from the groups, each with its own weight. The marks refer to the time frame that the visitor chooses for overviews and charts alike. The curves, tables, tiles, the map and the sources are one step further.

| Overview | Details |
|---|---|
| `/` | `/market`, and `/indicators/<slug>` for each indicator |
| `/places/<key>` | `/places/<key>/figures` |
| `/location?…` | `/location/details?…` |

The rules for the marks are in `web/src/components/indications.ts`, those for the results in `web/src/components/results.ts`, their reasons in `web/messages/de.json`. Data that is missing or not mapped never gets a mark.

## Addresses and surroundings

Addresses, facilities, noise and the map are fetched when a visitor asks for them. Nothing about an address is stored: results stay in memory for ten minutes, and the log names only the source and the reason of a failure.

| Data | Service | Setting in `.env` |
|---|---|---|
| Address search | [Photon](https://photon.komoot.io/) | `ADDRESS_SEARCH_URL` |
| Facilities and the town of a point | [Overpass API](https://overpass-api.de/) | `OVERPASS_URL` |
| Noise | [Umweltbundesamt](https://www.umweltbundesamt.de/themen/laerm/umgebungslaermrichtlinie/laermkarten) (UBA) | `NOISE_URL` |
| Map | [basemap.de](https://basemap.de/), loaded by the browser | – |

- Photon and Overpass are public servers that many projects share, without any guarantee. The app keeps to one request per second for each and to 5,000 (Photon) and 2,000 (Overpass) per day. **Replace both with a paid or own server before opening the app to a larger audience.** If the app runs in several instances, each one counts for itself.
- The noise service can take 20 seconds for an answer. The app asks at most twice per second and 8,000 times per day; a page needs eight requests, and up to eight more if the map has no value at the exact point. It gives up on a request after 25 seconds, and the tile then says that the value is not available.
- **Before publishing the app, have the UBA confirm the licence of the noise maps.** The service states none. For geodata of federal authorities the regulation GeoNutzV usually allows free use with attribution.
- The outside services see the address or the point, but not the visitor, because Groundy's server asks them.
- Another kind of address service needs its own adapter in place of `web/src/sources/photon.ts`.
- The map is the only thing a browser loads from elsewhere. Its server, `sgx.geodatenzentrum.de`, sees the visitor's IP address and the area shown. The page says so, and a privacy policy has to as well.

## Tests

```bash
./nextjs-guardrails/bin/verify        # everything, as in CI
cd web && pnpm vitest run             # unit tests; the database tests need Docker
cd web && pnpm exec playwright test   # browser tests with recorded data
```

Once before the first browser test: `cd web && pnpm exec playwright install chromium`.

## Structure

| Folder | Content |
|---|---|
| `db/migrations` | Database schema as SQL files named `V###__name.sql` |
| `web/src/domain` | Calculations as pure functions |
| `web/src/sources` | One adapter per source and the catalogue of all series |
| `web/src/import` | Fetching, checking and storing, command line |
| `web/src/db` | Access to PostgreSQL |
| `web/src/location` | Requests to the address and facility services, with their limits |
| `web/src/read` | `MarketReader` and `LocationReader`, the interfaces the user interface reads from |
| `web/src/app`, `web/src/components` | Pages and components |
| `web/messages/de.json` | All texts of the user interface |
| `docs` | Brief, design and implementation plan |

The web app connects with the role `groundy_read`, which can only read. The import uses the owner of the database.

## A separate backend later

Pages and components only know the `MarketReader` interface. Calculations, sources, import and database access work without Next.js and React, which an architecture test checks. A separate backend therefore only needs another implementation of `MarketReader` that speaks HTTP, selected in `web/src/read/index.ts`. The migrations follow Flyway's naming scheme, so a backend in Java or Go can run them too.

## Data sources

European Central Bank, Deutsche Bundesbank, the Federal Statistical Office (Destatis, directly and through the Bundesbank), Eurostat and the statistics of the Federal Employment Agency (Bundesagentur für Arbeit). Their terms require naming the source, which the detail views show next to every value. The overviews link to them. Our own calculations are marked as such.

Postcodes come from [OpenPLZ](https://www.openplzapi.org/), which takes them from OpenStreetMap: © OpenStreetMap contributors, available under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/). Anyone who passes on the postcode table must keep this licence.

Sun, precipitation and wind come from the [Deutscher Wetterdienst](https://www.dwd.de/): the yearly grids under CC BY 4.0, the hourly wind (HOSTRADA) under the GeoNutzV. The means are our own calculation. Noise levels come from the Umweltbundesamt.

Addresses and facilities come from OpenStreetMap as well, under the same licence. The map is basemap.de: © GeoBasis-DE / [BKG](https://www.bkg.bund.de), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
