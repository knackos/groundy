# Groundy part 3: overview as the first page

As of 2026-12-27 · Status: direction approved in the conversation on 2026-12-27; the calls below are open to correction
Basis: the designs of parts 1 and 2 and the conversation about the first page.

Markers: **[Decided]** = said or approved by the owner. **[Call]** = settled in this document; may be corrected.

Texts of the user interface are quoted in German, because that is the language of the interface.

## 1. Intent

The first page stacks search, curve, comparison chart and ten tiles. It is overloaded **[Decided]**. A buyer should first see grouped indications and trends for all data, and open the tiles and charts only where they want to know more.

### Goals
- One overview in four groups, with one short line per figure and a link from each group to its details.
- Each figure is marked as "eher günstig", "eher ungünstig" or "neutral" for a buyer, with the reason **[Decided]**.
- All existing tiles, charts, tables and the map stay, as detail views **[Decided]**.

### Not included
- New data, comparing or saving properties, accounts.
- Configurable groups. Tiles can still be arranged in the detail view.

### What would be a failure
- An overall grade, a count of plus and minus, a traffic light or a recommendation.
- A mark without a reason, or one that only a colour conveys.
- Missing data that looks good. "Nicht kartiert", "nicht gefunden" and "nicht verfügbar" never carry a mark.
- A value of the district, state or country that looks like one of the town.

This replaces the rule of parts 1 and 2 "no judgement of good or bad", for the overview only. The detail views keep their neutral wording. **[Call]**

## 2. What users see

| Address | Content |
|---|---|
| `/` | Overview for Germany. "Ort" and "Lage und Umwelt" say what to enter. |
| `/places/<key>` | The same overview, with "Ort" filled |
| `/location?…` | The same overview, with "Ort" and "Lage und Umwelt" filled |
| `/market` | Today's first page: curve, comparison, tiles |
| `/places/<key>/figures` | Today's town page |
| `/location/details?…` | Today's address page with map, facilities and environment |
| `/indicators/<slug>` | unchanged |

- Existing links to towns and addresses stay valid; they open the overview, which leads to the details. **[Call]**
- Every overview has the search box. Every detail view links back to its overview.
- A tap on the map stays in the detail view of the new point. **[Call]**

### The groups
| Group | Lines | Details |
|---|---|---|
| Kaufzeitpunkt (Deutschland) | Belastung, Bauzins, Leitzins, Pfandbriefrendite, Preisindex, Inflation | `/market` |
| Wirtschaft (Deutschland) | BIP growth, Arbeitslosenquote, Firmeninsolvenzen, Einwohner, Mittleres Alter | `/market#figures` |
| Ort | Arbeitslosenquote, Einwohner, Mittleres Alter, BIP je Einwohner, Firmeninsolvenzen | `/places/<key>/figures` |
| Lage und Umwelt | facilities found, Sonne, Niederschlag, Wind, Lärm Schiene, Lärm Straße | `/location/details?…` |

- A line has the name, value and period, the existing sentence about ten years and trend, the mark and its reason.
- If the town has no value of its own, the closest level that has one is shown, with its name and level.
- Each group names its sources once below its lines.
- Facilities: one line per kind found within 500 m. The others share one line "Nicht gefunden: …" with the hint that entries can be missing.
- Values load independently. A slow noise map holds up only its own lines.

## 3. Rules for the marks

The marks take the view of somebody who wants to buy and live there. All thresholds are **[Call]**. "Trend" is the existing one of the indicator, with its existing threshold for "seitwärts".

| Figure | eher günstig | eher ungünstig | otherwise |
|---|---|---|---|
| Belastung | 5 % or more below the average since 2005 | 5 % or more above | neutral |
| Bauzins, Leitzins, Pfandbriefrendite | trend falling | trend rising | neutral |
| Preisindex | trend falling | trend rising | neutral |
| BIP growth | 0.3 % or more | −0.3 % or less | neutral |
| Arbeitslosenquote, Firmeninsolvenzen | trend falling | trend rising | neutral |
| Inflation, Einwohner, Mittleres Alter, BIP je Einwohner | – | – | always neutral |
| Sonne | 5 % or more above the German average | 5 % or more below | neutral |
| Niederschlag, Wind | 10 % or more below the German average | 10 % or more above | neutral |
| Lärm | – | any level band, by day or night | no mark |
| Facilities | – | found within 500 m | no mark |

- Rates, prices, unemployment and insolvencies without a trend (under five years of data) get no mark: "Keine Einordnung möglich".
- Always neutral, with the reason: inflation pushes rates up but devalues debt; the number of inhabitants has a break in 2024; age is neither good nor bad; GDP per inhabitant is not adjusted for inflation.
- Falling prices count as favourable because the purchase gets cheaper. For an owner they are a loss, and the reason says so.
- The lowest band of the noise maps is 55 dB by day and 50 dB by night, so every band is a noticeable load.

## 4. Approaches

- **A: overview at the existing addresses, details below them. [Decided]** as part of the approved design. One overview for Germany, town and address; shared links stay valid.
- B: only a new first page, town and address pages unchanged. Less work, but town and surroundings would never appear in the overview.
- C: one page with sections that fold out. No new addresses, but the page stays heavy and a detail view cannot be shared.

## 5. Constraints

- The rules are pure functions with tests. Pages keep reading only through `MarketReader` and `LocationReader`.
- No chart and no map on an overview. An overview contacts no host but our own from the browser.
- `/location` and `/location/details` are `noindex`, keep the way they work without JavaScript, and log no address or coordinate.
- Works by keyboard and on a phone 320 px wide. All texts are in `de.json`.

## 6. Finished when

- `/` shows four groups and no chart, and every group with data leads to its details,
- every figure listed above appears with a mark and reason, or says why it has none,
- everything the old pages showed is still reachable,
- one failing source affects only its own lines,
- `./nextjs-guardrails/bin/verify full` passes.

## 7. Addendum after building it (2026-12-27)

- **A point without a climate value** says "Für diesen Punkt liegt kein Wert vor." instead of "nicht verfügbar", because nothing failed.
- **Climate does not wait** for the check whether a point is in Germany, so that a slow map service does not hold it up. Up to 1.5 km beyond the border, climate can therefore appear next to "außerhalb Deutschlands".
- **Own building:** if the address lies in a large building, the overview says so in a line without a mark, as the detail view does.
- **The way back** leads to the overview the visitor came from, so an address is not lost on the way through the market or the town. The browser tab remembers it in `sessionStorage` until it is closed; the server does not learn of it.

## 8. Time frame and overall indication (2026-12-27)

Requested and confirmed by the owner after trying the first version **[Decided]**. This replaces "an overall grade" and "a count" as failures in section 1. "Keine Empfehlung" stays next to the overall indication.

### Time frame
- Every overview has the time frame of the detail views. It is one choice for everything, with 10 years as the default.
- Trend, comparison and mark of each figure refer to that period, instead of the fixed 12 months, 5 years or 10 years in section 3. The line says since when.
- Belastung is compared with its average in the period, BIP growth is the average of the period. All thresholds stay.
- At least the last two values count, as in the charts. With fewer there is no mark.
- Climate, noise and facilities do not depend on it, and the page says so.
- If trend and latest value contradict each other, the figure is neutral with "Kein klares Bild" **[Call]**. Without this, insolvencies at their highest level would be "eher günstig" over 10 years, because they fell for years before they rose steeply.

### Overall indication
- Each group has a result: more favourable than unfavourable figures give "eher günstig", the reverse "eher ungünstig", as many of both "gemischt", only neutral ones "neutral" **[Call]**.
- Bauzins, Leitzins and Pfandbriefrendite count as one figure.
- The overall indication follows from the results of the groups in the same way. Each group counts the same.
- Figures without a mark do not count and are named, for example "Nicht berücksichtigt: Lärm Schiene". Facilities that were not found are not named, as they are no gap **[Call]**.
- A group without an input does not count. Slow noise maps are added when they arrive; until then the result says that they are still loading.
- Without JavaScript the address page shows everything for 10 years, without the choice.

## 9. Compact overview (2027-01-01)

Requested by the owner after trying it on the phone **[Decided]**. This replaces "the existing sentence about ten years and trend, the mark and its reason" and "Each group names its sources once" in section 2.

- A line shows name, value, period and mark. Its help icon unfolds the sentence about the time frame and the reason. The whole line can be tapped, and it works by keyboard and without JavaScript **[Call]**.
- What is missing stays visible: without a value the line says why, and a value without a mark says "keine Aussage" **[Call]**. Values of another level and outdated ones are still labelled in the line.
- The detail views show the same text for each figure. The tiles on `/market` keep their short neutral sentence; the page of each indicator has the full text **[Call]**.
- Sources appear in the detail views only. Every group with data links to them.
- How the overall indication comes about unfolds as well. "Keine Empfehlung" stays visible.

## 10. Growth next to its average (2027-01-01)

Requested by the owner **[Decided]**. This replaces the rule for BIP growth in sections 3 and 8.

- The latest value is compared with the average of the chosen period: "eher günstig" from 0.5 percentage points above, "eher ungünstig" from 0.5 below, otherwise neutral. Before, any average from 0.3 % counted as good, which is very little for growth over a year.
- The help and the page of the indicator say that the value is the change from the same quarter of the year before, and name the average.

## 11. Overview like a table (2027-01-01)

Requested by the owner **[Decided]**. Names stand on the left, and all marks of the page start in one column on the right. "Gesamteindruck" and its result share a row, followed by one short row for each group. The help icon next to "Keine Empfehlung" unfolds how the result comes about.

## 12. Fewer figures for "Kaufzeitpunkt" (2027-01-01)

Requested by the owner **[Decided]**. The overview no longer shows Leitzins and Pfandbriefrendite, so they no longer count for its results. Both stay on `/market` and keep their own pages. Bauzins is the only interest rate of the overview; the rule that interest rates count as one figure stays for the case that one returns.

## 13. Weighted results (2027-01-01)

Requested by the owner **[Decided]**. This replaces the rule for the results in section 8. Before, neutral figures had no influence, so a single unfavourable figure decided a group in which everything else was neutral.

| Mark | Weight |
|---|---|
| eher günstig | 1.7 |
| eher ungünstig | 1.0 |
| neutral | 0.5 |

- "eher günstig": the favourable figures weigh more than the unfavourable ones. Neutral figures do not count against them.
- "eher ungünstig": the unfavourable figures weigh more than the favourable and neutral ones together **[Call]**. Two neutral figures therefore cancel one unfavourable figure.
- Otherwise the result is "gemischt" if there are figures on both sides, or "neutral" if not **[Call]**.
- The overall indication weighs the results of the groups by the same rule, see section 16 for the weight of each group. A mixed group weighs as much as a neutral one **[Call]**.
- As many favourable as unfavourable figures give "eher günstig", because a favourable one weighs more.
- Inflation, Einwohner, Mittleres Alter and BIP je Einwohner are always neutral by rule, so they do not count **[Decided]**. A group with nothing else says "keine Aussage" and does not count either **[Call]**.

## 14. Fewer figures for "Wirtschaft in Deutschland" (2027-01-01)

Requested by the owner **[Decided]**. The overview no longer shows Einwohner and Mittleres Alter for Germany. Both stay on `/market`, keep their own pages and remain in the group of a town. The results do not change, because neither figure counts.

## 15. Order and closed groups (2027-01-01)

Requested by the owner **[Decided]**.

- The groups stand in the order Kaufzeitpunkt, Lage und Umwelt, Ort, Wirtschaft. The rows below "Gesamteindruck" follow it.
- Every group is closed at first and opens with a tap on its title, by keyboard and without JavaScript. "Gesamteindruck" is always open and shows the result of each closed group.
- Groups that still need an input are closed as well; their row says "noch keine Eingabe" **[Call]**.
- The page does not remember which groups were open **[Call]**.
- While the town of an address is being looked up, its group cannot be opened, because it would close again when the town arrives **[Call]**.

## 16. Weighted groups (2027-01-01)

Requested by the owner **[Decided]**. This replaces "Each group counts the same" in section 8.

| Group | Weight |
|---|---|
| Lage und Umwelt | 1.7 |
| Kaufzeitpunkt | 1.4 |
| Ort | 1.0 |
| Wirtschaft | 0.7 |

- For the overall indication, the weight of a group is multiplied by the weight of its result from section 13 **[Call]**. An unfavourable Kaufzeitpunkt (1.4 × 1.0) therefore outweighs a favourable Wirtschaft (0.7 × 1.7 = 1.19).
- Groups without an input or a result do not count.
- The help of "Gesamteindruck" names all weights and the rule **[Decided]**. It takes the numbers from the code, so that both always agree.

## 10. Facilities count once (2027-01-01)

Requested by the owner **[Decided]**. This replaces "one line per kind found within 500 m" in section 2 and the row "Facilities" in section 3.

- The radius is 300 m, in the overview, in the details and on the map.
- All facilities found share one line with one mark and count as one figure of the group, however many there are. The line names each kind with its distance.
- If none is found, there is no mark and nothing counts, as before.
- Noise of rail and road stay figures of their own, as they are measured and not derived from the distance **[Call]**.
