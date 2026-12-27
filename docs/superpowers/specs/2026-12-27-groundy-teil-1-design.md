# Groundy Teil 1: Kaufzeitpunkt und Wirtschaftslage

Stand: 27.12.2026 · Status: freigegeben am 27.12.2026
Grundlage: `docs/BRIEF.md` und das Gespräch dazu.

Kennzeichnung: **[Entschieden]** = vom Auftraggeber festgelegt oder bestätigt. **[Vorschlag]** = Annahme dieses Dokuments, darf korrigiert werden.

## 1. Anlass und Ziel

Der Auftraggeber sucht selbst eine Immobilie und ist der erste Kunde. Anbieter zeigen jeweils nur einzelne Daten. Groundy soll sie bündeln, aufbereiten und mit Werkzeugen aus dem Finanzhandel (Trendlinien) auswertbar machen.

Teil 1 beantwortet diese Fragen:

1. Sinken die Immobilienpreise, wenn die Bauzinsen steigen, und ist das bereits geschehen?
2. Gab es historisch einen „Sweet Spot“ aus Preisen und Bauzinsen, und wo stehen wir heute?
3. Welche Richtung zeigen die Reihen?
4. Wie steht es um die Wirtschaft in Land, Bundesland und Ort?

## 2. Umfang

### Enthalten
- Finanzkennzahlen im Zeitverlauf **[Entschieden]**
- Wirtschaftsdaten für Deutschland, Bundesland und Ort **[Entschieden]**
- Einordnung jeder Kennzahl plus Trendwerkzeuge **[Entschieden]**
- Allgemeine Kaufzeitpunkt-Kurve **[Entschieden]**
- Allgemeine Szenarien, etwa „Zins +1 Punkt, Preise −5 %“ **[Vorschlag]**
- Landkreis als gekennzeichnete Ersatzebene, wenn Ortswerte fehlen **[Vorschlag]**

### Nicht enthalten
- Bodenrichtwerte, Sprengnetter-Marktpreis **[Entschieden, zurückgestellt]**
- Flüchtlingsheime als Lagefaktor **[Entschieden, entfällt dauerhaft]**
- Persönlicher Rechner mit Kaufpreis, Eigenkapital oder Einkommen **[Entschieden]**
- Lage, Umwelt, Karte, Adresseingabe: Teil 2 **[Vorschlag]**
- Anmeldung (Google, Facebook), gespeicherte Kachel-Anordnung, Abos: direkt nach Teil 1 **[Vorschlag]**
- Kriminalität und Nachrichten: später **[Vorschlag]**

### Was ein Fehlschlag wäre
- Eine Kaufempfehlung, Ampel oder Gesamtnote statt nachvollziehbarer Einordnung.
- Eine Zukunftsprognose, die als Tatsache erscheint.
- Ein Kreis- oder Bundeswert, der wie ein Ortswert aussieht.
- Zahlen ohne Quelle und Stand.

## 3. Was Nutzer sehen

Alles ist öffentlich und ohne Konto nutzbar. Sprache: Deutsch. Texte liegen von Anfang an in Übersetzungsdateien, damit Englisch folgen kann.

### Startseite „Kaufzeitpunkt“
```
Kaufzeitpunkt Deutschland
Eine typische Rate ist heute schwerer zu tragen als in XX % der Quartale seit 2003.
[Kurve: Belastungsindex, günstige Phasen hinterlegt]
[Preisindex]  [Bauzins]  [Einkommen]      Zeitraum: 5 J | 10 J | alles
Trendlinie: aus | automatisch | selbst zeichnen
Szenario: Zins [+1,0]  Preise [-5 %]  ->  Belastung [..] statt [..]
```

### Kacheln
Jede Kachel zeigt aktuellen Wert, Einordnung, kleine Kurve, Region, Quelle, Datenstand. Ein Klick öffnet die große Kurve mit Trendwerkzeugen. Jede Kachel lädt für sich, ein Fehler betrifft nur sie.

- **Finanzen:** Leitzins, Bauzins, Pfandbriefrendite, Inflation, Preisindex.
- **Wirtschaft:** BIP, Arbeitslosenquote, Einwohnerzahl, Altersstruktur, Gewerbeanmeldungen, Insolvenzen.

Nutzer können Kacheln ein- und ausblenden und umsortieren. Die Anordnung bleibt nur im Browser gespeichert. **[Vorschlag]**

### Ortssuche
Eingabe von Bundesland, Ort oder PLZ. Bei mehreren Treffern wählt der Nutzer aus. „Ort“ heißt in Teil 1: Gemeinde. Ortsteile sind nicht einzeln suchbar, über die PLZ gelangt man zur zugehörigen Gemeinde. **[Vorschlag]** Die Ortsseite zeigt Ort, Kreis, Bundesland und Deutschland nebeneinander, soweit Werte vorliegen.

## 4. Berechnungen

### Belastungsindex (Kaufzeitpunkt-Kurve)
```
Belastung(t) = Preisindex(t) * Ratenfaktor(t) / verfügbares Einkommen je Einwohner(t)
Ratenfaktor(t) = m / (1 - (1 + m)^-360),  m = Bauzins(t) / 12 als Dezimalzahl
```
- Feste Laufzeit von 30 Jahren (360 Monatsraten) mit gleichbleibendem Zins **[Entschieden]**. Eine feste Anfangstilgung von 2 % wurde verworfen, weil Niedrigzinsphasen dann durch längere Laufzeiten zu günstig wirken.
- Bei Zins 0 ist der Ratenfaktor 1/360.
- Prüfwerte für 400.000 €: 1,2 % ergibt 1.324 €, 3,8 % ergibt 1.864 € im Monat.
- Einkommen je Einwohner, bundesweit **[Vorschlag]**.
- Quartalsweise. Bauzins ist der Mittelwert der Monate des Quartals.
- Alle Größen nominal, das Einkommen saisonbereinigt oder als Summe der letzten vier Quartale.
- Normiert: Durchschnitt des gesamten Zeitraums = 100. Höher bedeutet schwerer tragbar.
- Beginn: erstes Quartal, für das alle drei Reihen vorliegen, frühestens 2003, weil die Zinsreihe dort beginnt.
- „Günstige Phase“: Quartale im niedrigsten Fünftel aller Werte **[Vorschlag]**.
- Nebenkosten, Eigenkapital und regionale Einkommen sind nicht enthalten. Das steht sichtbar an der Kurve.
- Die Formel hat eine Versionsnummer. Änderungen führen zu einer Neuberechnung.

### Kreistyp-Variante
Den amtlichen Preisindex gibt es außer bundesweit nur nach Kreistyp, nicht je Ort. Die Ortsseite zeigt die Kurve des Kreistyps mit bundesweitem Einkommen und benennt beides. Ist die Reihe kürzer, wird sie nicht künstlich verlängert. Liefert die Quelle nur getrennte Reihen für Häuser und Eigentumswohnungen, werden beide angeboten und nicht gemischt.

### Einordnung je Kennzahl
- **Lage in der Geschichte:** Anteil der Werte der letzten 10 Jahre, die niedriger waren. Bei weniger als 5 Jahren Daten entfällt die Einordnung mit Hinweis.
- **Richtung:** Steigung einer linearen Regression über die letzten 12 Monate (bei Quartalswerten 4, bei Jahreswerten 5 Werte): steigend, fallend oder seitwärts. Die Schwelle für „seitwärts“ ist je Kennzahl festgelegt und dokumentiert.
- Formulierung sachlich, z. B. „höher als in 70 % der letzten 10 Jahre, Trend fallend“. Keine Wertung als gut oder schlecht.

### Trendwerkzeuge
Automatische Trendlinie für den sichtbaren Zeitraum, gleitender Durchschnitt, selbst gezeichnete Linie zwischen zwei Punkten. Linien enden am letzten Datenpunkt. Gezeichnete Linien werden nicht gespeichert.

### Szenarien
Zins ±3 Punkte und Preise ±30 % gegenüber heute, Einkommen unverändert. Beschriftung: „Rechenbeispiel, keine Prognose“.

### Zins und Preis
Beide Kurven übereinander, mit einem kurzen erklärenden Text: Steigende Zinsen erzeugen Preisdruck, aber keinen Automatismus. Die Seite behauptet keine Ursache allein aus dem Gleichlauf.

Beleg für den Text: Der Häuserpreisindex (2025 = 100) fiel von 109,6 im 2. Quartal 2022 auf 95,5 im 1. Quartal 2024, also um rund 13 %. Im 3. Quartal 2026 steht er bei 100,4 (vorläufig).

## 5. Datenquellen

| Kennzahl | Quelle | Stand der Prüfung |
|---|---|---|
| Leitzins (Einlagesatz) | EZB `FM/D.U2.EUR.4F.KR.DFR.LEV` | Abruf getestet |
| Bauzins (Neugeschäft, Effektivzins) | Bundesbank `BBIM1/M.DE.B.A2C.A.R.A.2250.EUR.N` | Abruf getestet, monatlich ab 01/2003 |
| Pfandbriefrendite (Hypothekenpfandbriefe) | Bundesbank `BBSIS/M.I.UMR.RD.EUR.MFISX.B.X100.A.R.A.A._Z._Z.A` | Abruf getestet, aktuell bis 11/2026 |
| Preisindex bundesweit | Destatis, Statistik 61262 | Werte 2021 bis 2026 auf der Website gesehen, lange Reihe über GENESIS zu prüfen |
| Preisindex nach Kreistyp | Destatis, Statistischer Bericht | Existenz bestätigt, Format und Beginn offen |
| Inflation | Destatis Verbraucherpreisindex | offen; die EZB-Reihe `ICP` endet 12/2025 und ist ungeeignet |
| Verfügbares Einkommen | Destatis, Volkswirtschaftliche Gesamtrechnungen | offen |
| Arbeitslosenquote Bund, Land, Kreis | Schnittstelle der Bundesagentur für Arbeit | Kreisabruf getestet, Zeitreihen-Abruf dokumentiert |
| Arbeitslose je Gemeinde | Bundesagentur für Arbeit, Download | Existenz bestätigt, keine gesicherte Quote |
| Einwohner, Alter, Gewerbe, Insolvenzen, BIP | Regionaldatenbank Deutschland | offen; Server antwortete im Test nicht, regionale Tiefe je Tabelle prüfen |
| Orte, PLZ, Kreise, Kreistyp | amtliches Gemeindeverzeichnis, BBSR-Kreistypen | offen; Lizenz der PLZ-Zuordnung prüfen |

**Zugang:** GENESIS lehnte den Testabruf ohne gültige Zugangsdaten ab (401). Ein eigenes kostenloses Konto ist einzuplanen, Zugangsdaten liegen nur auf dem Server.

**Erster Arbeitsschritt des Plans:** alle offenen Quellen mit echten Abrufen klären, einschließlich Lizenz und Namensnennung bei gewerblicher Nutzung.

- Fehlt eine Wirtschaftskennzahl auf Ortsebene, gilt die nächsthöhere Ebene mit Kennzeichnung.
- Fehlt sie ganz, entfällt die Kachel in Teil 1.
- Preisindex, Bauzins und Einkommen sind unverzichtbar. Fehlt eine davon, wird vor dem Weiterbau Rücksprache gehalten.

## 6. Ansätze

| | A: Live ohne Datenbank | **B: Eigene Datensammlung, eine Anwendung** | C: Getrenntes Backend |
|---|---|---|---|
| Vorteil | schnell gebaut | schnell, ausfallsicher, Quelle und Stand je Wert | skaliert, eigene App möglich |
| Nachteil | hängt von jeder Quelle ab | Datenbank und Abrufe zu betreiben | zwei Systeme |

**[Entschieden]: B**, mit der Vorgabe, dass das Datenmodell einen späteren Umzug der Datenbank in ein separates Backend erlaubt.

## 7. Aufbau

- Eine Next.js-16-Anwendung (App Router, TypeScript, pnpm) mit PostgreSQL. Die Prüfungen aus `nextjs-guardrails` gelten.
- Vier Bereiche mit klaren Grenzen:
  1. **Quellen:** je Quelle ein Adapter, der Rohdaten in das gemeinsame Format übersetzt.
  2. **Import:** prüft und speichert Werte, stößt Berechnungen an.
  3. **Fachlogik:** Index, Einordnung, Szenarien als reine Funktionen ohne Datenbank und Next.js.
  4. **Oberfläche:** liest nur über eine Leseschnittstelle.

### Regeln für den späteren Umzug
- Nur Import und Leseschnittstelle greifen auf die Datenbank zu. Seiten und Komponenten nie direkt.
- Quellen, Import und Fachlogik importieren nichts aus Next.js.
- Die Leseschnittstelle liefert eigene Typen, keine Datenbankzeilen. Später kann dahinter ein HTTP-Aufruf stehen, ohne die Oberfläche zu ändern.
- Das Schema entsteht durch versionierte SQL-Migrationen, die auch ein Backend in Java oder Go ausführen kann.
- Keine Fachlogik in Triggern oder gespeicherten Prozeduren, keine Funktionen, die an einen Hosting-Anbieter gebunden sind.
- Marktdaten liegen in einem eigenen Schema `market`. Nutzerdaten kommen später in ein getrenntes Schema `account`, ohne Fremdschlüssel zwischen beiden.

## 8. Datenmodell

```
source 1--n series n--1 indicator
                series n--1 region (parent_id -> region)
                series 1--n observation n--1 import_run
```

| Tabelle | Zweck und wichtige Felder |
|---|---|
| `source` | Anbieter: Name, URL, Lizenz, Text der Namensnennung |
| `indicator` | Kennzahl: stabiler Schlüssel (`mortgage_rate`), Einheit, Nachkommastellen, Schwelle „seitwärts“ |
| `region` | Amtlicher Schlüssel, Ebene (`country`, `state`, `district`, `municipality`, `district_type`), Name, übergeordnete Region, Kreistyp, gültig von/bis |
| `region_postal_code` | PLZ zu Gemeinde, n:m |
| `series` | Kennzahl + Region + Quelle + Frequenz + Variante (z. B. Haus/Wohnung), externer Schlüssel, `kind` = `sourced` oder `derived`, Formelversion |
| `observation` | Reihe, Periodenbeginn, Wert, Status (`final`, `provisional`), `recorded_at`, Importlauf |
| `import_run` | Quelle, Start, Ende, Ergebnis, Anzahl, Fehlertext |

Regeln:
- **Neue Kennzahlen oder Orte sind neue Zeilen, keine neuen Spalten oder Tabellen.**
- **Revisionen bleiben erhalten.** Amtliche Stellen korrigieren Werte nachträglich. Ein geänderter Wert erzeugt eine neue Zeile mit neuem `recorded_at`. Gelesen wird die jüngste. Eindeutig ist (Reihe, Periode, `recorded_at`).
- **Importe sind wiederholbar.** Ein erneuter Lauf mit gleichen Daten ändert nichts.
- Werte sind `numeric`, Perioden `date`, Zeitpunkte `timestamptz` in UTC.
- Regionen haben interne IDs. Der amtliche Schlüssel ist nur zusammen mit der Gültigkeit eindeutig, weil Gemeinden fusionieren.
- Anzeigenamen der Kennzahlen stehen in den Übersetzungsdateien, nicht in der Datenbank.
- Berechnete Reihen nutzen dieselben Tabellen und lassen sich jederzeit neu erzeugen.

## 9. Import und Fehlerfälle

- Täglicher, zeitgesteuerter Lauf je Quelle, zusätzlich von Hand startbar. Quellen sind voneinander unabhängig.
- Jede Antwort wird an der Grenze geprüft: Format, Einheit, Zeitraum, plausible Werte. Bei Verstoß wird nichts aus dieser Reihe übernommen, der letzte gute Stand bleibt sichtbar.
- Zeitlimit und begrenzte Wiederholungen mit wachsendem Abstand.
- Schlägt eine Quelle drei Läufe hintereinander fehl, wird der Betreiber benachrichtigt.
- Ist ein Wert älter als für seine Frequenz üblich, zeigt die Kachel „Daten möglicherweise veraltet“.

## 10. Sicherheit und Datenschutz

- In Teil 1 entstehen keine Nutzerkonten, und Groundy speichert auf dem Server keine personenbezogenen Nutzungsprofile.
- Keine Drittanbieter-Skripte, Schriften werden selbst ausgeliefert.
- Der Import ist nicht öffentlich erreichbar. Falls die Zielumgebung einen Aufruf per HTTP verlangt, ist er mit einem Geheimnis geschützt. Die Oberfläche nutzt einen Datenbankbenutzer, der nur lesen darf.
- Eingaben der Suche werden geprüft, Anfragen begrenzt, Sicherheits-Header inklusive Content Security Policy gesetzt.
- Impressum, Datenschutzerklärung und der Hinweis „keine Anlage- oder Kaufberatung“ gehören zum Start. Die Texte liefert oder prüft der Auftraggeber.

## 11. Tests

- Fachlogik: Einzeltests mit von Hand nachgerechneten Beispielen.
- Adapter: Tests gegen gespeicherte echte Antworten, auch fehlerhafte. Keine Live-Abrufe in der CI.
- Import: Tests gegen echtes PostgreSQL für Wiederholung, Revision und Teilausfall.
- Oberfläche: Ende-zu-Ende-Tests für Startseite, Ortssuche, Ersatzebene und ausgefallene Kachel.
- Zugänglichkeit: Kurven haben eine Tabellenansicht, Farben sind nie das einzige Merkmal.

## 12. Fertig ist Teil 1, wenn

- die Kurve ab dem frühestmöglichen Quartal läuft und günstige Phasen zeigt,
- ein Nutzer jede deutsche Gemeinde findet und bei jedem Wert Ebene, Quelle und Stand erkennt,
- der Ausfall einer Quelle die übrigen Kacheln nicht beeinträchtigt,
- ein zweiter Import derselben Daten keine Zeilen hinzufügt,
- `./nextjs-guardrails/bin/verify` durchläuft.

## 13. Betrieb und Repository

- **Zielumgebung und Budget: bewusst offen.** Die Entscheidung fällt vor der Veröffentlichung und blockiert die Entwicklung nicht. Bis dahin läuft alles lokal.
- Damit beide Wege offenbleiben (eigener Server oder verwalteter Dienst):
  - Anwendung und Import laufen als Container, PostgreSQL ist austauschbar, Konfiguration kommt aus Umgebungsvariablen.
  - Der Import ist ein eigenständiger Befehl, den jeder Zeitplaner starten kann. Er arbeitet in kleinen, fortsetzbaren Schritten je Quelle und Region.
  - Störungsmeldungen laufen über eine austauschbare Schnittstelle, lokal ins Protokoll. Der Versandweg folgt mit der Zielumgebung.
- Veröffentlichung, Backups, Überwachung und die Begrenzung von Anfragen auf Serverebene sind ein eigener Abschnitt nach der Entscheidung.
- **Repository: öffentlich [Entschieden].** Die Sicherheitsfunktionen von GitHub (CodeQL, Secret Scanning, blockierende Prüfungen) sind dem Auftraggeber wichtiger als ein geheimer Quellcode. Folge: Geheimnisse, Zugangsdaten und Nutzerdaten gehören nie ins Repository.

## 14. Dem Bauenden überlassen

Diagrammbibliothek (muss zwei Achsen und eigene Linien unterstützen), Datenbankzugriff, Übersetzungsbibliothek, Gestaltung im Detail, genaue Import-Uhrzeiten, Schwellen für „seitwärts“, Plausibilitätsgrenzen.

## Nachtrag aus der Quellenprüfung (27.12.2026, nach der Freigabe)

- Preisindex, Einkommen, Einwohner und BIP kommen für Deutschland von Eurostat statt aus GENESIS, weil dort keine Zugangsdaten nötig sind.
- Die Preisreihe beginnt dort 2005. Die Kaufzeitpunkt-Kurve läuft daher ab dem 1. Quartal 2005 statt 2003.
- Inflation wird aus dem Verbraucherpreisindex der Bundesbank berechnet.
- Umsetzung in zwei Plänen: 1a Deutschland, 1b Bundesland, Kreis, Ort und Kreistyp.
