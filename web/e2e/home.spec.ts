import { expect, test, type Page } from "@playwright/test";

const affordability = (page: Page) =>
  page.getByRole("region", { name: "Kaufzeitpunkt Deutschland" });

const range = (page: Page) =>
  page.getByRole("group", { name: "Zeitraum für alle Diagramme" });
const comparison = (page: Page) =>
  page.getByRole("region", { name: "Preise und Zinsen im Vergleich" });

test.beforeEach(async ({ page }) => {
  await page.goto("/market");
  // The chart is drawn in the browser, so from here on the page reacts to input.
  await expect(affordability(page).locator("svg").first()).toBeVisible();
});

test("states where the latest quarter stands", async ({ page }) => {
  await expect(
    page.getByText(
      "Im 2. Quartal 2026 war die Monatsrate für eine Immobilie, gemessen am Einkommen, 7 % höher als im Durchschnitt seit 2005.",
    ),
  ).toBeVisible();
  await expect(page.getByText("Region: Deutschland").first()).toBeVisible();
  await expect(page.getByText(/Eigene Berechnung/).first()).toBeVisible();
  await expect(page.getByText(/27\.12\.2026/).first()).toBeVisible();
});

test("offers the values as a table", async ({ page }) => {
  await range(page).getByLabel("Alles").check();
  const section = affordability(page);
  await section.getByText("Als Tabelle anzeigen").click();
  const row = section.getByRole("row", { name: /1\. Quartal 2015/ });
  await expect(row).toContainText("81,2");
  await expect(row).toContainText("günstige Phase");
  await expect(
    section.getByRole("row", { name: /2\. Quartal 2026/ }),
  ).toContainText("vorläufig");

  await range(page).getByLabel("5 Jahre").check();
  await expect(row).toBeHidden();
});

test("a trend line can be set with the keyboard", async ({ page }) => {
  await range(page).getByLabel("Alles").check();
  const section = affordability(page);
  await section.getByLabel("Aus").focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await expect(section.getByLabel("Selbst zeichnen")).toBeChecked();
  await section.getByLabel("Beginn der Linie").selectOption("1. Quartal 2015");
  await section.getByLabel("Ende der Linie").selectOption("2. Quartal 2026");
  await expect(section.getByRole("status")).toHaveText(
    "Linie von 1. Quartal 2015 (81,2) bis 2. Quartal 2026 (106,9)",
  );
});

test("a trend line can be drawn with two clicks, a third one starts again", async ({
  page,
}) => {
  const section = affordability(page);
  await section.getByLabel("Selbst zeichnen").check();
  const chart = section.getByRole("img", { name: "Kaufzeitpunkt" });
  const box = await chart.boundingBox();
  if (!box) throw new Error("chart has no size");
  const click = (share: number) =>
    chart.click({
      position: { x: box.width * share, y: box.height / 2 },
    });
  const from = section.getByLabel("Beginn der Linie");
  const to = section.getByLabel("Ende der Linie");
  await click(0.3);
  await expect(from).not.toHaveValue("");
  await expect(to).toHaveValue("");
  await click(0.7);
  await expect(to).not.toHaveValue("");
  await click(0.5);
  await expect(from).not.toHaveValue("");
  await expect(to).toHaveValue("");
});

test("explains the curve in short sentences, the method on request", async ({
  page,
}) => {
  const section = affordability(page);
  await expect(section.getByText(/^Kurve hoch: /)).toBeVisible();
  await expect(
    section.getByText(/^Grün: .* im gewählten Zeitraum/),
  ).toBeVisible();
  const method = section.getByText(/ohne Eigenkapital und Nebenkosten/);
  await expect(method).toBeHidden();
  await section.getByText("Wie wird das berechnet?").click();
  await expect(method).toBeVisible();
});

test("one range applies to every chart and tile and is remembered", async ({
  page,
}) => {
  const tile = page
    .getByRole("region", { name: "Kennzahlen" })
    .getByRole("listitem")
    .filter({ hasText: "Bauzins" })
    .first();
  await expect(range(page).getByLabel("10 Jahre")).toBeChecked();
  await expect(tile).toContainText("Oktober 2016: ");

  await range(page).getByLabel("1 Jahr", { exact: true }).check();
  await expect(tile).toContainText("Oktober 2025: ");
  await affordability(page).getByText("Als Tabelle anzeigen").click();
  await comparison(page).getByText("Als Tabelle anzeigen").click();
  // From the 2nd quarter of 2025, and from October 2025 next to monthly rates.
  await expect(
    affordability(page).getByRole("row", { name: /Quartal/ }),
  ).toHaveCount(5);
  await expect(
    comparison(page).getByRole("row", { name: /Quartal/ }),
  ).toHaveCount(3);

  await tile.getByRole("link", { name: "Bauzins" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bauzins");
  await expect(range(page).getByLabel("1 Jahr", { exact: true })).toBeChecked();
});

test("one month still shows a line for quarterly values", async ({ page }) => {
  await range(page).getByLabel("1 Monat").check();
  await expect(page.getByText(/mindestens ihre letzten zwei/)).toBeVisible();
  const section = affordability(page);
  await section.getByText("Als Tabelle anzeigen").click();
  await expect(section.getByRole("row", { name: /Quartal/ })).toHaveCount(2);
});

test("compares prices and mortgage rate first, others on request", async ({
  page,
}) => {
  const section = comparison(page);
  const legend = section.locator(".chart-legend li");
  const note = section.getByText(/erzwingen aber keinen Rückgang.*rund 13 %/);
  await expect(section.locator(".chart-canvas svg")).toBeVisible();
  await expect(legend).toHaveText(["Preisindex", "Bauzins"]);
  await expect(note).toBeVisible();

  await section.getByLabel("Inflation").check();
  await section.getByLabel("Preisindex").uncheck();
  await expect(legend).toHaveText(["Bauzins", "Inflation"]);
  await expect(note).toBeHidden();

  await page.reload();
  await expect(legend).toHaveText(["Bauzins", "Inflation"]);
  await section.getByLabel("Bauzins").uncheck();
  await section.getByLabel("Inflation").uncheck();
  await expect(
    section.getByText("Bitte mindestens eine Kennzahl auswählen."),
  ).toBeVisible();
});

test("marks the cheapest quarters of the chosen range", async ({ page }) => {
  const section = affordability(page);
  const cheap = section.getByRole("row", { name: /günstige Phase/ });
  await section.getByText("Als Tabelle anzeigen").click();
  for (const [option, count] of [
    ["Alles", 17],
    ["5 Jahre", 4],
    ["6 Monate", 1],
  ] as const) {
    await range(page).getByLabel(option).check();
    await expect(cheap).toHaveCount(count);
  }
});

test("starts in the colours of the device", async ({ page }) => {
  await expect(page.getByLabel("Hell")).toBeChecked();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.getByLabel("Dunkel")).toBeChecked();
  await expect(page.getByLabel("Wie Gerät")).toHaveCount(0);
});

test("switches between light and dark and sends the choice with the page", async ({
  page,
}) => {
  const background = () =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const line = affordability(page).locator('path[stroke="#338ced"]').first();
  await page.getByLabel("Dunkel").check();
  expect(await background()).toBe("rgb(25, 25, 25)");
  await expect(line).toBeAttached();

  // The server knows the choice, so the page never flashes in the other colours.
  const html = await (await page.request.get("/market")).text();
  expect(html).toContain('data-theme="dark"');
  await page.reload();
  await expect(page.getByLabel("Dunkel")).toBeChecked();

  await page.emulateMedia({ colorScheme: "dark" });
  await page.getByLabel("Hell").check();
  expect(await background()).toBe("rgb(255, 255, 255)");
  await expect(line).not.toBeAttached();
});

test("fits a narrow phone without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await affordability(page).getByText("Als Tabelle anzeigen").click();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
