import { expect, test, type Page } from "@playwright/test";

const tiles = (page: Page) =>
  page.getByRole("region", { name: "Kennzahlen" }).getByRole("listitem");
const names = (page: Page) => tiles(page).getByRole("heading");

const DEFAULT = [
  "Leitzins",
  "Bauzins",
  "Pfandbriefrendite",
  "Inflation",
  "Preisindex",
  "Wirtschaftswachstum (BIP)",
  "Arbeitslosenquote",
  "Einwohner",
  "Mittleres Alter",
  "Firmeninsolvenzen",
];

test("shows ten tiles with value, reading, region, source and date", async ({
  page,
}) => {
  await page.goto("/market");
  await expect(names(page)).toHaveText(DEFAULT);
  const rate = tiles(page).filter({ hasText: "Bauzins" }).first();
  await expect(rate).toContainText("4,26 %");
  await expect(rate).toContainText("Oktober 2026 (vorläufig)");
  await expect(rate).toContainText(
    "Höher als in 100 % der letzten 10 Jahre, Trend steigend",
  );
  await expect(rate).toContainText("Region: Deutschland");
  await expect(rate).toContainText("Quelle: Deutsche Bundesbank");
  await expect(rate).toContainText("abgerufen am 27.12.2026");
  // The recorded answer for this series covers only three years.
  await expect(tiles(page).first()).toContainText(
    "Zu wenige Daten für eine Einordnung",
  );
});

test("remembers order and hidden tiles, and can be reset", async ({ page }) => {
  await page.goto("/market");
  await page.getByRole("button", { name: "Anpassen" }).click();
  await page.getByRole("button", { name: "Bauzins nach oben" }).click();
  await page.getByRole("button", { name: "Inflation ausblenden" }).click();
  await page.getByRole("button", { name: "Fertig" }).click();
  const changed = [
    "Bauzins",
    "Leitzins",
    "Pfandbriefrendite",
    "Preisindex",
    "Wirtschaftswachstum (BIP)",
    ...DEFAULT.slice(6),
  ];
  await expect(names(page)).toHaveText(changed);
  await page.reload();
  await expect(names(page)).toHaveText(changed);

  await page.getByRole("button", { name: "Anpassen" }).click();
  await page.getByRole("button", { name: "Inflation einblenden" }).click();
  await page.getByRole("button", { name: "Zurücksetzen" }).click();
  await expect(names(page)).toHaveText(DEFAULT);
});

test("a broken stored layout falls back to the default", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("groundy.tiles.v1", '{"order":[1,"x"');
  });
  await page.goto("/market");
  await expect(names(page)).toHaveText(DEFAULT);
});

test("a tile opens the page of its indicator", async ({ page }) => {
  await page.goto("/market");
  await page.getByRole("link", { name: "Bauzins", exact: true }).click();
  await expect(page).toHaveURL(/\/indicators\/mortgage-rate$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bauzins");
  await expect(page.getByText("4,26 %").first()).toBeVisible();
  await expect(page.getByText(/vorläufig/).first()).toBeVisible();
  await expect(page.locator(".chart-canvas svg")).toBeVisible();
  // By role, because a page left early can leave hidden, not yet shown parts behind.
  await expect(page.getByRole("radio", { name: "Automatisch" })).toBeVisible();
});

for (const slug of [
  "deposit-rate",
  "pfandbrief-yield",
  "inflation",
  "house-price-index",
  "gdp-growth",
  "unemployment-rate",
  "inhabitants",
  "median-age",
  "company-insolvencies",
]) {
  test(`has a page for ${slug}`, async ({ page }) => {
    expect((await page.goto(`/indicators/${slug}`))?.status()).toBe(200);
    await expect(page.locator(".chart-canvas svg")).toBeVisible();
  });
}

test("an unknown indicator is not found", async ({ page }) => {
  for (const slug of ["unknown", "toString"]) {
    const response = await page.goto(`/indicators/${slug}`);
    expect(response?.status()).toBe(404);
  }
  await expect(page.getByText("Seite nicht gefunden")).toBeVisible();
});
