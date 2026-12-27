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

const expectFit = async (page: Page, path: string) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, path).toBeLessThanOrEqual(320);
};

test("the first page shows four groups and no chart", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Überblick");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    BUY,
    ECONOMY,
    "Ort",
    LOCATION,
  ]);
  await expect(lines(page, BUY)).toHaveCount(6);
  await expect(lines(page, ECONOMY)).toHaveCount(5);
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

test("a line has value, period, trend, mark and reason", async ({ page }) => {
  await page.goto("/");
  const rate = line(page, BUY, "Bauzins");
  await expect(rate).toContainText("4,26 %");
  await expect(rate).toContainText("Oktober 2026 (vorläufig)");
  await expect(rate).toContainText(
    "Höher als in 100 % der letzten 10 Jahre, Trend steigend",
  );
  await expect(rate).toContainText("− eher ungünstig");
  await expect(rate).toContainText("Steigende Zinsen machen Kredite teurer.");
  await expect(group(page, BUY)).toContainText("Quelle: Deutsche Bundesbank");
  await expect(group(page, BUY)).toContainText("Quelle: EZB-Statistiken");
});

test("every figure is judged by its rule", async ({ page }) => {
  await page.goto("/");
  for (const [name, figure, mark] of [
    [BUY, "Belastung", "eher ungünstig"],
    [BUY, "Pfandbriefrendite", "eher ungünstig"],
    [BUY, "Preisindex", "neutral"],
    [BUY, "Inflation", "neutral"],
    [ECONOMY, "Wirtschaftswachstum (BIP)", "eher günstig"],
    [ECONOMY, "Arbeitslosenquote", "neutral"],
    [ECONOMY, "Firmeninsolvenzen", "eher ungünstig"],
    [ECONOMY, "Einwohner", "neutral"],
    [ECONOMY, "Mittleres Alter", "neutral"],
  ] as const) {
    await expect(line(page, name, figure), figure).toContainText(mark);
  }
  // The recorded answer for this series covers only three years.
  await expect(line(page, BUY, "Leitzins")).toContainText(
    "Keine Einordnung möglich: zu wenige Daten.",
  );
  await expect(line(page, BUY, "Leitzins")).not.toContainText(MARKS);
});

test("the groups lead to the curves and tiles", async ({ page }) => {
  await page.goto("/");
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
  await expect(lines(page, town)).toHaveCount(5);
  await expect(line(page, town, "Einwohner")).toContainText("252.668");
  const rate = line(page, town, "Arbeitslosenquote");
  await expect(rate).toContainText("7,9 %");
  await expect(rate).not.toContainText("Bundesland");
  const insolvencies = line(page, town, "Firmeninsolvenzen");
  await expect(insolvencies).toContainText("903");
  // Next to the number, so that nobody takes it for the one of Kiel.
  await expect(insolvencies.locator(".indication-value")).toContainText(
    "Schleswig-Holstein (Bundesland)",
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
  await expect(
    line(page, /^Ort: Neuenkirchen/, "Arbeitslosenquote"),
  ).toContainText("(Kreis)");
});

test("overviews fit a narrow phone", async ({ page }) => {
  await expectFit(page, "/");
  await expectFit(page, "/places/01002000");
  await expectFit(page, HOUSE);
});

const expectHouse = async (page: Page) => {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ADDRESS);
  await expect(page.getByText("Lage: auf die Hausnummer genau")).toBeVisible();
  await expect(line(page, BUY, "Bauzins")).toContainText("4,26 %");
  await expect(lines(page, /^Ort: München/)).toHaveCount(5);

  const building = lines(page, LOCATION).filter({ hasText: "Großes Gebäude" });
  await expect(building).toHaveCount(1);
  await expect(building).toContainText(/150\sm/);
  await expect(building).toContainText("eher ungünstig");
  const missing = lines(page, LOCATION).filter({ hasText: "Nicht gefunden:" });
  await expect(missing).toContainText("Tankstelle");
  await expect(missing).toContainText("500");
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
};

test("an address fills all four groups", async ({ page }) => {
  await page.goto(HOUSE);
  await expectHouse(page);
  await expect(line(page, LOCATION, "Sonne")).toContainText("2016–2025");
  for (const name of [
    /OpenStreetMap/,
    "Deutscher Wetterdienst",
    "Umweltbundesamt",
  ]) {
    await expect(
      group(page, LOCATION).getByRole("link", { name }),
    ).toBeVisible();
  }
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
  const road = line(page, LOCATION, "Lärm Straße");
  await expect(road).toContainText("55–59 dB");
  await expect(road).toContainText("Nacht (LNight): nicht verfügbar");
  await expect(road).toContainText("eher ungünstig");
  const rail = line(page, LOCATION, "Lärm Schiene");
  await expect(rail).toContainText("nicht kartiert");
  await expect(rail).toContainText("Nicht kartiert heißt nicht leise.");
  await expect(rail).not.toContainText(MARKS);
  await expect(line(page, LOCATION, "Sonne")).toContainText("neutral");
});

test("a slow source holds up only its own lines", async ({ page }) => {
  // The recorded surroundings of this point come late.
  await page.goto(BERLIN, { waitUntil: "commit" });
  await expect(line(page, LOCATION, "Sonne")).toContainText("neutral");
  await expect(line(page, BUY, "Bauzins")).toContainText("4,26 %");
  await expect(line(page, LOCATION, "Im Umkreis von 500 m")).toContainText(
    "Daten werden geladen",
  );
  await expect(line(page, LOCATION, "Im Umkreis von 500 m")).toHaveCount(0);
  await expect(
    lines(page, LOCATION).filter({ hasText: "Bahnstrecke" }),
  ).not.toHaveCount(0);
});

test("on the coast a missing value says so, a neighbour's is labelled", async ({
  page,
}) => {
  await page.goto("/location?lat=54.18000&lon=12.08000");
  const sun = line(page, LOCATION, "Sonne");
  await expect(sun).toContainText("Für diesen Punkt liegt kein Wert vor.");
  await expect(sun).not.toContainText(MARKS);
  await expect(line(page, LOCATION, "Wind")).toContainText(
    /Wert des nächsten Feldes, etwa 700\sm entfernt/,
  );
});

test("sources that failed never read like good news", async ({ page }) => {
  await page.goto("/location?lat=54.32000&lon=10.13000");
  await expect(group(page, "Ort")).toContainText(
    "Daten derzeit nicht verfügbar",
  );
  const failed = lines(page, LOCATION);
  await expect(failed).toHaveCount(6); // surroundings, three of climate, two of noise
  for (const one of await failed.all()) {
    await expect(one).toContainText("Daten derzeit nicht verfügbar");
    await expect(one).not.toContainText(MARKS);
  }
});

test("a point outside Germany says so and lists nothing", async ({ page }) => {
  await page.goto("/location?lat=55.00000&lon=7.00000");
  for (const name of ["Ort", LOCATION]) {
    await expect(group(page, name)).toContainText(
      "Dieser Punkt liegt außerhalb Deutschlands.",
    );
    await expect(lines(page, name)).toHaveCount(0);
  }
});

test("the way back from any details keeps the address", async ({ page }) => {
  await page.goto(HOUSE);
  for (const details of [
    "Details zum Kaufzeitpunkt",
    "Details zur Wirtschaft",
    "Details zum Ort",
  ]) {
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
  await page.getByRole("link", { name: "Details zur Wirtschaft" }).click();
  await expect(back).toHaveAttribute("href", "/places/01002000");
  // The details of another town do not lead to this one.
  await page.goto("/places/09162000/figures");
  await expect(back).toHaveAttribute("href", "/places/09162000");
  await page.goto("/");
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
