import { expect, test } from "@playwright/test";

// Runs against a server where reading gdp_growth fails, see playwright.config.ts.
test("one failing indicator leaves the other tiles intact", async ({
  page,
}) => {
  await page.goto("/market");
  const tiles = page
    .getByRole("region", { name: "Kennzahlen" })
    .getByRole("listitem");
  await expect(tiles).toHaveCount(10);
  const failed = tiles.filter({ hasText: "Daten derzeit nicht verfügbar" });
  await expect(failed).toHaveCount(1);
  await expect(failed).toContainText("Wirtschaftswachstum");
  await expect(tiles.filter({ hasText: "Datenstand" })).toHaveCount(9);
  await expect(page.getByText(/7 % höher als im Durchschnitt/)).toBeVisible();
  const comparison = page.getByRole("region", { name: "Preise und Zinsen" });
  await expect(comparison.locator(".chart-canvas svg")).toBeVisible();
  await expect(
    comparison.getByLabel(/^Wirtschaftswachstum.*nicht verfügbar/),
  ).toBeVisible();
});

test("one failing indicator takes only its own line of the overview", async ({
  page,
}) => {
  await page.goto("/");
  const lines = page.locator(".indication");
  await expect(lines).toHaveCount(11);
  await expect(page.getByText("Daten werden geladen")).toHaveCount(0);
  const failed = lines.filter({ hasText: "Daten derzeit nicht verfügbar" });
  await expect(failed).toHaveCount(1);
  await expect(failed).toContainText("Wirtschaftswachstum");
  await expect(failed).not.toContainText(/günstig|neutral/);
  await expect(
    page
      .getByRole("region", { name: "Wirtschaft in Deutschland" })
      .locator(".verdict"),
  ).toContainText("Nicht berücksichtigt: Wirtschaftswachstum (BIP)");
});
