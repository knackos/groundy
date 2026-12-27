# Groundy

Groundy bündelt Daten rund um den Immobilienkauf in Deutschland. Die erste Ausbaustufe zeigt, wie schwer eine typische Kreditrate im Vergleich zu früher zu tragen ist, dazu Bauzins, Preisindex, Inflation und weitere Kennzahlen im Zeitverlauf.

Groundy ist keine Anlage- oder Kaufberatung.

## Voraussetzungen

- Docker mit Compose
- Node 24.24 und pnpm 12.31, am einfachsten über [mise](https://mise.jdx.dev)

Nach dem Klonen:

```bash
git submodule update --init nextjs-guardrails
pnpm install
cp .env.example .env   # danach beide Passwörter ersetzen, auch in den URLs
```

## Starten

Alles in Containern:

```bash
docker compose up --build -d --wait
docker compose run --rm migrate
docker compose run --rm import
```

Die Seite läuft dann unter <http://127.0.0.1:3000>.

Zum Entwickeln nur die Datenbank im Container:

```bash
docker compose up -d --wait db
cd web
pnpm db:migrate
pnpm market:import
pnpm dev
```

Ohne Datenbank, mit aufgezeichneten Daten (`DATABASE_READ_URL` muss dafür leer sein):

```bash
cd web
DATABASE_READ_URL= MARKET_DATA=fixture pnpm dev
```

Die Passwörter gelten ab dem ersten Start der Datenbank. Wer sie später in `.env` ändert, muss sie auch in PostgreSQL ändern oder das Volume neu anlegen. Dabei gehen die gespeicherten Daten verloren, auch frühere Stände revidierter Werte.

## Import

`pnpm market:import` holt alle Reihen bei EZB, Bundesbank und Eurostat, prüft sie und berechnet daraus Inflation und Belastungsindex. Mit `--source ecb`, `bundesbank` oder `eurostat` läuft nur eine Quelle.

- Der Befehl lässt sich beliebig oft wiederholen. Unveränderte Werte erzeugen keine neuen Zeilen, revidierte Werte eine zusätzliche.
- Unplausible oder unvollständige Lieferungen werden abgelehnt, der letzte gute Stand bleibt sichtbar. Der Grund steht in `market.import_run`.
- Der Exit-Code ist 1, wenn eine Quelle nicht vollständig übernommen wurde.
- Für den täglichen Lauf genügt ein Zeitplaner, der den Befehl oder den Container `import` startet. Eingerichtet ist noch keiner.

## Tests

```bash
./nextjs-guardrails/bin/verify        # alles, wie in der CI
cd web && pnpm vitest run             # Einzeltests, die Datenbanktests brauchen Docker
cd web && pnpm exec playwright test   # Browsertests mit aufgezeichneten Daten
```

Einmalig vor den Browsertests: `cd web && pnpm exec playwright install chromium`.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `db/migrations` | Datenbankschema als SQL-Dateien `V###__name.sql` |
| `web/src/domain` | Berechnungen als reine Funktionen |
| `web/src/sources` | Adapter je Quelle und Katalog aller Reihen |
| `web/src/import` | Abruf, Prüfung und Speicherung, Kommandozeile |
| `web/src/db` | Zugriff auf PostgreSQL |
| `web/src/read` | Leseschnittstelle `MarketReader` für die Oberfläche |
| `web/src/app`, `web/src/components` | Seiten und Komponenten |
| `web/messages/de.json` | alle Texte der Oberfläche |
| `docs` | Auftrag, Entwurf und Umsetzungsplan |

Die Webseite greift mit der Rolle `groundy_read` zu, die nur lesen darf. Der Import nutzt den Eigentümer der Datenbank.

## Späteres eigenes Backend

Seiten und Komponenten kennen nur das Interface `MarketReader`. Fachlogik, Quellen, Import und Datenbankzugriff kommen ohne Next.js und React aus, ein Architekturtest prüft das. Für ein getrenntes Backend genügt daher eine weitere Umsetzung von `MarketReader`, die HTTP spricht, und ihre Auswahl in `web/src/read/index.ts`. Die Migrationen folgen dem Namensschema von Flyway und lassen sich auch von einem Backend in Java oder Go ausführen.

## Datenquellen

Europäische Zentralbank, Deutsche Bundesbank, Statistisches Bundesamt (über die Bundesbank) und Eurostat. Die Nutzungsbedingungen verlangen die Nennung der Quelle, sie steht bei jedem Wert. Eigene Berechnungen sind als solche gekennzeichnet.
