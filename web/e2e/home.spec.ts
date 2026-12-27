import { expect, test, type Page } from "@playwright/test";

const affordability = (page: Page) =>
  page.getByRole("region", { name: "Kaufzeitpunkt Deutschland" });

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  // The chart is drawn in the browser, so from here on the page reacts to input.
  await expect(affordability(page).locator("svg").first()).toBeVisible();
});

test("states where the latest quarter stands", async ({ page }) => {
  await expect(
    page.getByText(
      "Eine typische Rate war im 2. Quartal 2026 schwerer zu tragen als in 68 % der übrigen Quartale seit 2005.",
    ),
  ).toBeVisible();
  await expect(page.getByText("Region: Deutschland").first()).toBeVisible();
  await expect(page.getByText(/Eigene Berechnung/).first()).toBeVisible();
  await expect(page.getByText(/27\.12\.2026/).first()).toBeVisible();
});

test("calculates a scenario", async ({ page }) => {
  const scenario = page.getByRole("region", { name: "Szenario" });
  await expect(
    scenario.getByText("Rechenbeispiel, keine Prognose"),
  ).toBeVisible();
  await expect(scenario.getByRole("status")).toContainText("106,9 statt 106,9");
  await scenario.getByLabel("Zins").fill("1");
  await scenario.getByLabel("Preise").fill("-5");
  await expect(scenario.getByRole("status")).toContainText("114,2 statt 106,9");
});

test("offers the values as a table", async ({ page }) => {
  const section = affordability(page);
  await section.getByText("Als Tabelle anzeigen").click();
  const row = section.getByRole("row", { name: /1\. Quartal 2015/ });
  await expect(row).toContainText("81,2");
  await expect(row).toContainText("günstige Phase");
  await expect(
    section.getByRole("row", { name: /2\. Quartal 2026/ }),
  ).toContainText("vorläufig");

  await section.getByLabel("5 Jahre").check();
  await expect(row).toBeHidden();
});

test("a trend line can be set with the keyboard", async ({ page }) => {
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

test("shows prices and rates together without claiming a cause", async ({
  page,
}) => {
  const section = page.getByRole("region", { name: "Preise und Bauzinsen" });
  await expect(section.locator("svg").first()).toBeVisible();
  await expect(
    section.getByText(/erzwingen aber keinen Rückgang.*rund 13 %/),
  ).toBeVisible();
});

test("fits a narrow phone without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await affordability(page).getByText("Als Tabelle anzeigen").click();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
