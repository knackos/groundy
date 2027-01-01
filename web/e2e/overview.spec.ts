import { expect, test, type Page } from "@playwright/test";

const BUY = "Kaufzeitpunkt in Deutschland";
const ECONOMY = "Wirtschaft in Deutschland";
const LOCATION = "Lage und Umwelt";
const ADDRESS = "Leopoldstraße 50, 80802 München";
const HOUSE = `/location?lat=48.15780&lon=11.58533&address=${encodeURIComponent(ADDRESS)}`;
const BERLIN = "/location?lat=52.51860&lon=13.37620";
const MARKS = /eher günstig|eher ungünstig|neutral/;

const group = (page: Page, name: string | RegExp) =>
  page.getByRole("region", { name, exact: true });
const lines = (page: Page, name: string | RegExp) =>
  group(page, name).getByRole("listitem");
const line = (page: Page, name: string | RegExp, figure: string) =>
  lines(page, name).filter({ has: page.getByText(figure, { exact: true }) });

/** Groups are closed at first. */
const open = async (page: Page, ...names: (string | RegExp)[]) => {
  for (const name of names) {
    await group(page, name).locator(".overview-fold > summary").click();
  }
};

const expectFit = async (page: Page, path: string) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  for (const title of await page.locator(".overview-fold > summary").all()) {
    await title.click();
  }
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, path).toBeLessThanOrEqual(320);
};

test("the first page shows four groups and no chart", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Überblick");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "Gesamteindruck",
    BUY,
    LOCATION,
    "Ort",
    ECONOMY,
  ]);
  await open(page, BUY, LOCATION, "Ort", ECONOMY);
  await expect(lines(page, BUY).locator(".indication-name")).toHaveText([
    "Belastung",
    "Bauzins",
    "Preisindex",
    "Inflation",
  ]);
  await expect(lines(page, ECONOMY).locator(".indication-name")).toHaveText([
    "Wirtschaftswachstum (BIP)",
    "Arbeitslosenquote",
    "Firmeninsolvenzen",
  ]);
  await expect(group(page, "Ort")).toContainText(
    "Bitte oben einen Ort oder eine Postleitzahl eingeben.",
  );
  await expect(group(page, LOCATION)).toContainText(
    "Bitte oben eine Adresse eingeben.",
  );
  await expect(page.getByText("Sie sind keine Empfehlung.")).toBeVisible();
  await expect(page.getByText("Daten werden geladen")).toHaveCount(0);
  await expect(page.locator(".chart-canvas, canvas, polyline")).toHaveCount(0);
});

test("the groups are closed until they are opened", async ({ page }) => {
  await page.goto(HOUSE);
  const names = [BUY, LOCATION, /^Ort: München/, ECONOMY];
  await expect(overall(page).locator(".overall-result")).toBeVisible();
  await expect(overall(page).getByRole("listitem")).toHaveCount(4);
  for (const name of names) {
    await expect(group(page, name).getByRole("heading")).toBeVisible();
    await expect(group(page, name).locator(".verdict")).toBeHidden();
    await expect(lines(page, name)).toHaveCount(0);
  }
  await open(page, LOCATION);
  await expect(line(page, LOCATION, "Sonne")).toBeVisible();
  await expect(lines(page, BUY)).toHaveCount(0);
  // By keyboard as well.
  const title = group(page, LOCATION).locator(".overview-fold > summary");
  await title.press("Enter");
  await expect(lines(page, LOCATION)).toHaveCount(0);
});

test("a line has value, period and mark, its help trend and reason", async ({
  page,
}) => {
  await page.goto("/");
  await open(page, BUY);
  const rate = line(page, BUY, "Bauzins");
  await expect(rate).toContainText("4,26 %");
  await expect(rate).toContainText("Oktober 2026 (vorläufig)");
  await expect(rate).toContainText("− eher ungünstig");

  const help = rate.getByText(/Steigende Zinsen machen Kredite teurer\./);
  await expect(help).toBeHidden();
  await rate.locator(".help-icon").click();
  await expect(help).toBeVisible();
  await expect(help).toContainText(
    "Seit Oktober 2016: höher als in 100 % der Werte, Trend steigend",
  );
  // By keyboard as well.
  await rate.locator("summary").press("Enter");
  await expect(help).toBeHidden();
});

test("growth says what it is compared with", async ({ page }) => {
  const text =
    /Veränderung gegenüber dem Vorjahresquartal\. Seit .*, Durchschnitt 0,8\s% · Die Wirtschaft entwickelt sich etwa wie im Durchschnitt des Zeitraums\./;
  await page.goto("/");
  await open(page, ECONOMY);
  const growth = line(page, ECONOMY, "Wirtschaftswachstum (BIP)");
  await expect(growth.getByText(text)).toBeHidden();
  await growth.locator("summary").click();
  await expect(growth.getByText(text)).toBeVisible();
  await page.goto("/indicators/gdp-growth");
  await expect(page.getByText(text)).toBeVisible();
});

test("the details explain a figure like the help of the overview", async ({
  page,
}) => {
  const rate =
    "Seit Oktober 2016: höher als in 100 % der Werte, Trend steigend · Steigende Zinsen machen Kredite teurer.";
  await page.goto("/indicators/mortgage-rate");
  await expect(page.getByText(rate)).toBeVisible();
  await range(page).getByLabel("5 Jahre").check();
  await expect(page.getByText(/^Seit Oktober 2021: /)).toBeVisible();
  await range(page).getByLabel("10 Jahre").check();

  await page.goto("/market");
  await expect(
    page.getByText(/Die Rate belastet das Einkommen stärker/),
  ).toBeVisible();
  await page.goto("/places/01002000/figures");
  await expect(
    page.getByRole("region", { name: "Arbeitslosenquote" }),
  ).toContainText(/Seit .*: höher als in \d+ % der Werte/);
  await page.goto(HOUSE.replace("/location", "/location/details"));
  for (const text of [
    "Mehr Sonne als im deutschen Durchschnitt.",
    "Hier ist Verkehrslärm amtlich kartiert.",
    "Kann Lärm, Verkehr oder Schatten bringen.",
  ]) {
    await expect(page.getByText(text).first()).toBeVisible();
  }
});

test("figures that are not in the overview stay in the details", async ({
  page,
}) => {
  await page.goto("/market");
  for (const name of ["Leitzins", "Pfandbriefrendite"]) {
    await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await page.goto("/indicators/deposit-rate");
  await expect(
    page.getByText(/^Seit .*: höher als in .* Kein klares Bild/),
  ).toBeVisible();
  await page.goto("/indicators/pfandbrief-yield");
  await expect(
    page.getByText(/Steigende Zinsen machen Kredite teurer\./),
  ).toBeVisible();
});

test("only the details name the sources", async ({ page }) => {
  for (const path of ["/", "/places/01002000", HOUSE]) {
    await page.goto(path);
    await expect(page.getByText("Daten werden geladen")).toHaveCount(0);
    await expect(page.getByRole("main")).not.toContainText(/Quellen?:/);
  }
  await page.goto("/market");
  await expect(page.getByRole("main")).toContainText(
    "Quelle: Deutsche Bundesbank",
  );
  await expect(page.getByRole("main")).toContainText("Quelle: EZB-Statistiken");
  await page.goto("/places/01002000/figures");
  await expect(page.getByRole("main")).toContainText("Quelle:");
  await page.goto(HOUSE.replace("/location", "/location/details"));
  for (const name of [
    /OpenStreetMap/,
    "Deutscher Wetterdienst",
    "Umweltbundesamt",
  ]) {
    await expect(
      page.getByRole("main").getByRole("link", { name }).first(),
    ).toBeVisible();
  }
});

test("every figure is judged by its rule", async ({ page }) => {
  await page.goto("/");
  await open(page, BUY, ECONOMY);
  for (const [name, figure, mark] of [
    [BUY, "Belastung", "eher ungünstig"],
    [BUY, "Preisindex", "eher ungünstig"],
    [BUY, "Inflation", "neutral"],
    [ECONOMY, "Wirtschaftswachstum (BIP)", "neutral"],
    [ECONOMY, "Arbeitslosenquote", "eher ungünstig"],
    [ECONOMY, "Firmeninsolvenzen", "neutral"],
  ] as const) {
    await expect(line(page, name, figure), figure).toContainText(mark);
  }
  // Fell for years, then rose to its highest value.
  await expect(line(page, ECONOMY, "Firmeninsolvenzen")).toContainText(
    "Kein klares Bild: Der aktuelle Wert widerspricht dem Trend.",
  );
});

const overall = (page: Page) =>
  page.getByRole("region", { name: "Gesamteindruck" });
const verdict = (page: Page, name: string | RegExp) =>
  group(page, name).locator(".verdict");
const range = (page: Page) => page.getByRole("group", { name: /^Zeitraum/ });

test("the overall indication follows from the results of the groups", async ({
  page,
}) => {
  await page.goto("/");
  await expect(verdict(page, BUY)).toContainText("eher ungünstig");
  // Growth and insolvencies are neutral and together weigh as much as unemployment.
  await expect(verdict(page, ECONOMY)).toContainText("neutral");
  await expect(overall(page).locator(".overall-result")).toContainText(
    "eher ungünstig",
  );
  await expect(overall(page).getByRole("listitem")).toHaveText([
    /^Kaufzeitpunkt.*eher ungünstig/,
    /^Lage und Umwelt.*noch keine Eingabe/,
    /^Ort.*noch keine Eingabe/,
    /^Wirtschaft.*neutral/,
  ]);
  await expect(overall(page)).toContainText("Sie sind keine Empfehlung.");
});

test("the help of the overall indication names all weights", async ({
  page,
}) => {
  await page.goto("/");
  const help = overall(page).locator(".overall-help");
  await expect(help.getByRole("listitem")).toHaveCount(0);
  await help.locator("summary").click();
  await expect(help).toContainText(
    "eher günstig 1,7, eher ungünstig 1,0, neutral 0,5",
  );
  await expect(help.getByRole("listitem")).toHaveText([
    "Lage und Umwelt: 1,7",
    "Kaufzeitpunkt: 1,4",
    "Ort: 1,0",
    "Wirtschaft: 0,7",
  ]);
});

test("the time frame changes figures, groups and the overall indication", async ({
  page,
}) => {
  await page.goto("/");
  await open(page, BUY, ECONOMY);
  await expect(range(page).getByLabel("10 Jahre")).toBeChecked();
  const prices = line(page, BUY, "Preisindex");
  await expect(prices).toContainText("eher ungünstig");

  await range(page).getByLabel("5 Jahre").check();
  await expect(prices).toContainText("eher günstig");
  await expect(prices).toContainText("Seit 2. Quartal 2021:");
  await expect(verdict(page, BUY)).toContainText("eher günstig");
  await expect(verdict(page, ECONOMY)).toContainText("eher ungünstig");

  await range(page).getByLabel("Alles").check();
  await expect(verdict(page, BUY)).toContainText("eher ungünstig");
  await expect(verdict(page, ECONOMY)).toContainText("eher günstig");
  // Kaufzeitpunkt weighs more than Wirtschaft, although that is favourable.
  await expect(overall(page).locator(".overall-result")).toContainText(
    "eher ungünstig",
  );

  // One choice for the overview and the details.
  await group(page, BUY)
    .getByRole("link", { name: "Details zum Kaufzeitpunkt" })
    .click();
  await expect(
    page
      .getByRole("group", { name: "Zeitraum für alle Diagramme" })
      .getByLabel("Alles"),
  ).toBeChecked();
  await page.goto("/");
  await expect(range(page).getByLabel("Alles")).toBeChecked();
});

test("the groups lead to the curves and tiles", async ({ page }) => {
  await page.goto("/");
  await open(page, BUY, ECONOMY);
  await expect(
    group(page, ECONOMY).getByRole("link", { name: "Details zur Wirtschaft" }),
  ).toHaveAttribute("href", "/market#figures");
  await group(page, BUY)
    .getByRole("link", { name: "Details zum Kaufzeitpunkt" })
    .click();
  await expect(page).toHaveURL(/\/market$/);
  await expect(page.locator(".chart-canvas svg").first()).toBeVisible();
  await page.getByRole("link", { name: "Bauzins", exact: true }).click();
  await expect(page).toHaveURL(/\/indicators\/mortgage-rate$/);
});

test("a town fills its group and names the level of other values", async ({
  page,
}) => {
  const town = "Ort: Kiel, Landeshauptstadt";
  await page.goto("/places/01002000");
  await open(page, BUY, LOCATION, town);
  await expect(lines(page, town)).toHaveCount(5);
  await expect(line(page, town, "Einwohner")).toContainText("252.668");
  for (const figure of ["Einwohner", "Mittleres Alter"]) {
    await expect(line(page, town, figure)).toContainText("neutral");
  }
  const rate = line(page, town, "Arbeitslosenquote");
  await expect(rate).toContainText("7,9 %");
  await expect(rate).not.toContainText("Bundesland");
  const insolvencies = line(page, town, "Firmeninsolvenzen");
  await expect(insolvencies).toContainText("903");
  // Next to the number, so that nobody takes it for the one of Kiel.
  await expect(insolvencies.locator(".indication-value")).toContainText(
    "Schleswig-Holstein (Bundesland)",
  );
  await expect(verdict(page, town)).toContainText("eher günstig");
  await expect(overall(page).locator(".overall-result")).toContainText(
    "eher günstig",
  );
  await expect(line(page, BUY, "Bauzins")).toContainText("4,26 %");
  await expect(group(page, LOCATION)).toContainText(
    "Bitte oben eine Adresse eingeben.",
  );
  await expect(page.locator(".chart-canvas")).toHaveCount(0);
  await group(page, town)
    .getByRole("link", { name: "Details zum Ort" })
    .click();
  await expect(page).toHaveURL(/\/places\/01002000\/figures$/);
});

test("a town without a rate of its own never passes off that of the district", async ({
  page,
}) => {
  await page.goto("/search?q=Neuenkirchen");
  await page
    .getByRole("link", { name: /Neuenkirchen/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/places\/\d{8}$/);
  await open(page, /^Ort: Neuenkirchen/);
  await expect(
    line(page, /^Ort: Neuenkirchen/, "Arbeitslosenquote"),
  ).toContainText("(Kreis)");
});

test("all marks start in one column", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(HOUSE);
  await open(page, BUY, LOCATION, /^Ort: München/, ECONOMY);
  await expect(page.getByText("Daten werden geladen")).toHaveCount(0);
  const starts = await page
    .locator(".indication-sign")
    .evaluateAll((signs) =>
      signs.map((sign) => Math.round(sign.getBoundingClientRect().left)),
    );
  expect(starts.length).toBeGreaterThan(20);
  expect(new Set(starts).size).toBe(1);

  // A long word does not run into the help icon.
  const gaps = await page
    .locator(".indication-row:has(.mark)")
    .evaluateAll((rows) =>
      rows.map((row) => {
        const edge = (name: string) =>
          row.querySelector(name)?.getBoundingClientRect();
        return (edge(".help-icon")?.left ?? 0) - (edge(".mark")?.right ?? 0);
      }),
    );
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(4);
});

test("overviews fit a narrow phone", async ({ page }) => {
  await expectFit(page, "/");
  await expectFit(page, "/places/01002000");
  await expectFit(page, HOUSE);
});

const expectHouse = async (page: Page) => {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ADDRESS);
  await open(page, BUY, LOCATION, /^Ort: München/);
  await expect(page.getByText("Lage: auf die Hausnummer genau")).toBeVisible();
  await expect(line(page, BUY, "Bauzins")).toContainText("4,26 %");
  await expect(lines(page, /^Ort: München/)).toHaveCount(5);

  const building = lines(page, LOCATION).filter({ hasText: "Großes Gebäude" });
  await expect(building).toHaveCount(1);
  await expect(building).toContainText(/150\sm/);
  await expect(building).toContainText("eher ungünstig");
  const missing = lines(page, LOCATION).filter({ hasText: "Nicht gefunden:" });
  await expect(missing).toContainText("Tankstelle");
  await expect(missing).toContainText("300");
  await expect(missing).toContainText("Einträge können fehlen");
  await expect(missing).not.toContainText(MARKS);

  for (const [figure, value, mark] of [
    ["Sonne", "1.256", "eher günstig"],
    ["Niederschlag", "940", "eher ungünstig"],
    ["Wind", "2,5", "eher günstig"],
    ["Lärm Straße", "60–64", "eher ungünstig"],
  ] as const) {
    await expect(line(page, LOCATION, figure)).toContainText(value);
    await expect(line(page, LOCATION, figure)).toContainText(mark);
  }
  for (const name of [BUY, /^Ort: München/, LOCATION]) {
    await expect(verdict(page, name)).toContainText("eher ungünstig");
  }
  await expect(overall(page).locator(".overall-result")).toContainText(
    "eher ungünstig",
  );
};

test("an address fills all four groups", async ({ page }) => {
  await page.goto(HOUSE);
  await expectHouse(page);
  await expect(line(page, LOCATION, "Sonne")).toContainText("2016–2025");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex/,
  );
  await expect(page.locator("canvas, .chart-canvas")).toHaveCount(0);
  await group(page, LOCATION)
    .getByRole("link", { name: "Details zu Lage und Umwelt" })
    .click();
  await expect(page).toHaveURL(
    /\/location\/details\?lat=48\.15780&lon=11\.58533&/,
  );
  expect(new URL(page.url()).searchParams.get("address")).toBe(ADDRESS);
});

test("what is not known about noise is told apart and never marked", async ({
  page,
}) => {
  await page.goto(BERLIN);
  await open(page, LOCATION);
  const road = line(page, LOCATION, "Lärm Straße");
  await expect(road).toContainText("55–59 dB");
  await expect(road).toContainText("Nacht (LNight): nicht verfügbar");
  await expect(road).toContainText("eher ungünstig");
  const rail = line(page, LOCATION, "Lärm Schiene");
  await expect(rail).toContainText("nicht kartiert");
  await expect(rail).toContainText("Nicht kartiert heißt nicht leise.");
  await expect(rail).not.toContainText(MARKS);
  await expect(line(page, LOCATION, "Sonne")).toContainText("neutral");
  await expect(verdict(page, LOCATION)).toContainText(
    "Nicht berücksichtigt: Lärm Schiene",
  );
});

test("several facilities share one line and count once", async ({ page }) => {
  await page.goto("/location?lat=48.13920&lon=11.56200");
  await open(page, LOCATION);
  const around = line(page, LOCATION, "Im Umkreis von 300 m");
  await expect(around).toHaveCount(1);
  for (const kind of ["Großes Gebäude", "Einkaufszentrum", "Bahnstrecke"]) {
    await expect(around).toContainText(kind);
  }
  await expect(around.locator(".mark")).toHaveCount(1);
  await expect(around).toContainText("eher ungünstig");
  await expect(around).toContainText("Zählt als eine Kennzahl");
  await expect(
    lines(page, LOCATION).filter({ hasText: "Bahnstrecke" }),
  ).toHaveCount(1);
});

test("a slow source holds up only its own lines", async ({ page }) => {
  // The recorded surroundings of this point come late.
  await page.goto(BERLIN, { waitUntil: "commit" });
  await open(page, BUY, LOCATION);
  await expect(line(page, LOCATION, "Sonne")).toContainText("neutral");
  await expect(line(page, BUY, "Bauzins")).toContainText("4,26 %");
  await expect(line(page, LOCATION, "Im Umkreis von 300 m")).toContainText(
    "Daten werden geladen",
  );
  await expect(line(page, LOCATION, "Im Umkreis von 300 m")).toContainText(
    "Hauptstraße B 2",
  );
});

test("results do not wait for slow noise maps and add them later", async ({
  page,
}) => {
  // The recorded noise of this point comes late.
  await page.goto("/location?lat=53.56081&lon=9.95616", {
    waitUntil: "commit",
  });
  await open(page, LOCATION);
  const note = "Die Lärmkarten werden noch geladen.";
  await expect(verdict(page, LOCATION)).toContainText("keine Aussage");
  await expect(verdict(page, LOCATION)).toContainText(note);
  await expect(overall(page)).toContainText(note);
  await expect(line(page, LOCATION, "Lärm Straße")).toContainText(
    "Daten werden geladen",
  );
  await expect(line(page, LOCATION, "Lärm Straße")).toContainText("65–69 dB");
  await expect(verdict(page, LOCATION)).toContainText("eher ungünstig");
  await expect(page.getByText(note)).toHaveCount(0);
});

test("on the coast a missing value says so, a neighbour's is labelled", async ({
  page,
}) => {
  await page.goto("/location?lat=54.18000&lon=12.08000");
  await open(page, LOCATION);
  const sun = line(page, LOCATION, "Sonne");
  await expect(sun).toContainText("Für diesen Punkt liegt kein Wert vor.");
  await expect(sun).not.toContainText(MARKS);
  await expect(line(page, LOCATION, "Wind")).toContainText(
    /Wert des nächsten Feldes, etwa 700\sm entfernt/,
  );
});

test("sources that failed never read like good news", async ({ page }) => {
  await page.goto("/location?lat=54.32000&lon=10.13000");
  await open(page, LOCATION, "Ort");
  await expect(group(page, "Ort")).toContainText(
    "Daten derzeit nicht verfügbar",
  );
  await expect(verdict(page, LOCATION)).toContainText("keine Aussage");
  const failed = lines(page, LOCATION);
  await expect(failed).toHaveCount(6); // surroundings, three of climate, two of noise
  for (const one of await failed.all()) {
    await expect(one).toContainText("Daten derzeit nicht verfügbar");
    await expect(one).not.toContainText(MARKS);
  }
});

test("a point outside Germany says so and lists nothing", async ({ page }) => {
  await page.goto("/location?lat=55.00000&lon=7.00000");
  await open(page, LOCATION, "Ort");
  for (const name of ["Ort", LOCATION]) {
    await expect(group(page, name)).toContainText(
      "Dieser Punkt liegt außerhalb Deutschlands.",
    );
    await expect(lines(page, name)).toHaveCount(0);
  }
  await expect(overall(page).getByRole("listitem").nth(1)).toContainText(
    "keine Aussage",
  );
});

test("the way back from any details keeps the address", async ({ page }) => {
  await page.goto(HOUSE);
  for (const [name, details] of [
    [BUY, "Details zum Kaufzeitpunkt"],
    [ECONOMY, "Details zur Wirtschaft"],
    [/^Ort: München/, "Details zum Ort"],
  ] as const) {
    await open(page, name);
    await page.getByRole("link", { name: details }).click();
    await expect(page).not.toHaveURL(/\/location/);
    await page.getByRole("link", { name: "Zum Überblick" }).click();
    await expect(page).toHaveURL(/\/location\?lat=48\.15780&lon=11\.58533&/);
    expect(new URL(page.url()).searchParams.get("address")).toBe(ADDRESS);
  }
});

test("the way back leads to the overview that was seen last", async ({
  page,
}) => {
  const back = page.getByRole("link", { name: "Zum Überblick" });
  await page.goto("/market");
  await expect(back).toHaveAttribute("href", "/");
  await page.goto("/places/01002000");
  await open(page, ECONOMY);
  await page.getByRole("link", { name: "Details zur Wirtschaft" }).click();
  await expect(back).toHaveAttribute("href", "/places/01002000");
  // The details of another town do not lead to this one.
  await page.goto("/places/09162000/figures");
  await expect(back).toHaveAttribute("href", "/places/09162000");
  await page.goto("/");
  await open(page, ECONOMY);
  await page.getByRole("link", { name: "Details zur Wirtschaft" }).click();
  await expect(back).toHaveAttribute("href", "/");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the overview of an address is complete", async ({ page }) => {
    await page.goto(HOUSE);
    await expectHouse(page);
    await expect(page.getByText("Daten werden geladen")).toHaveCount(0);
  });
});
