# Groundy

Groundy brings together data for people who want to buy property in Germany. The first release shows how hard a typical mortgage instalment is to bear compared with the past, along with mortgage rates, house prices, inflation and other indicators over time.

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
docker compose run --rm import
```

The page is then available at <http://127.0.0.1:3000>.

For development, with only the database in a container:

```bash
docker compose up -d --wait db
cd web
pnpm db:migrate
pnpm market:import
pnpm dev
```

Without a database, using recorded data (`DATABASE_READ_URL` must be empty for this):

```bash
cd web
DATABASE_READ_URL= MARKET_DATA=fixture pnpm dev
```

The passwords take effect when the database starts for the first time. If you change them in `.env` later, also change them in PostgreSQL or recreate the volume. Recreating it deletes the stored data, including earlier versions of revised values.

## Import

`pnpm market:import` fetches all series from the ECB, the Bundesbank and Eurostat, checks them, and calculates inflation and the affordability index. `--source ecb`, `bundesbank` or `eurostat` limits the run to one source.

- You can repeat the command as often as you like. Unchanged values add no rows, a revised value adds one.
- Implausible or incomplete deliveries are rejected and the last good values stay visible. The reason is stored in `market.import_run`.
- The exit code is 1 if a source could not be imported completely.
- For daily updates, let any scheduler start the command or the `import` container. None is set up yet.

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
| `web/src/read` | `MarketReader`, the interface the user interface reads from |
| `web/src/app`, `web/src/components` | Pages and components |
| `web/messages/de.json` | All texts of the user interface |
| `docs` | Brief, design and implementation plan |

The web app connects with the role `groundy_read`, which can only read. The import uses the owner of the database.

## A separate backend later

Pages and components only know the `MarketReader` interface. Calculations, sources, import and database access work without Next.js and React, which an architecture test checks. A separate backend therefore only needs another implementation of `MarketReader` that speaks HTTP, selected in `web/src/read/index.ts`. The migrations follow Flyway's naming scheme, so a backend in Java or Go can run them too.

## Data sources

European Central Bank, Deutsche Bundesbank, the Federal Statistical Office (through the Bundesbank) and Eurostat. Their terms require naming the source, which is shown next to every value. Our own calculations are marked as such.
