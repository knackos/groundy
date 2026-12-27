import { expect, test, type Page } from "@playwright/test";

const BUY = "Kaufzeitpunkt in Deutschland";
const ECONOMY = "Wirtschaft in Deutschland";
const LOCATION = "Lage und Umwelt";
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
  await expect(insolvencies).toContainText("Schleswig-Holstein (Bundesland)");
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
});
