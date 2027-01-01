import { expect, test, type Page } from "@playwright/test";

const section = (page: Page, name: string) =>
  page.getByRole("region", { name, exact: true });
const row = (page: Page, name: string, text: string | RegExp) =>
  section(page, name).getByRole("row").filter({ hasText: text });

test("a city that is its own district appears once, with figures of both", async ({
  page,
}) => {
  await page.goto("/places/01002000/figures");
  await expect(page).toHaveTitle("Kiel, Landeshauptstadt – Groundy");
  const inhabitants = section(page, "Einwohner");
  await expect(inhabitants.getByRole("row")).toHaveCount(4); // header, city, state, country
  await expect(row(page, "Einwohner", "Kiel")).toContainText("252.668");
  await expect(row(page, "Einwohner", "Kiel")).toContainText(
    "Kreisfreie Stadt",
  );
  await expect(inhabitants).toContainText("Zensus 2022");
  await expect(inhabitants).toContainText("Eingemeindungen");

  const rate = section(page, "Arbeitslosenquote");
  await expect(row(page, "Arbeitslosenquote", "Kiel")).toContainText("7,9 %");
  await expect(row(page, "Arbeitslosenquote", "Kiel")).toContainText(
    "November 2026",
  );
  await expect(row(page, "Arbeitslosenquote", "Deutschland")).toContainText(
    "6,2 %",
  );
  await expect(
    rate.getByRole("link", { name: /Bundesagentur für Arbeit/ }).first(),
  ).toHaveAttribute("href", "https://statistik.arbeitsagentur.de/");
});

test("figures of the state are not passed off as those of the city", async ({
  page,
}) => {
  await page.goto("/places/01002000/figures");
  const name = "Firmeninsolvenzen";
  await expect(row(page, name, "Kiel")).toContainText("–");
  await expect(row(page, name, "Schleswig-Holstein")).toContainText("903");
  await expect(section(page, name)).toContainText(
    "Für Kiel, Landeshauptstadt nicht verfügbar. Das Diagramm zeigt Schleswig-Holstein (Bundesland).",
  );
});

test("a municipality in a district shows four levels", async ({ page }) => {
  await page.goto("/search?q=Neuenkirchen");
  await page
    .getByRole("link", { name: /Neuenkirchen/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/places\/\d{8}$/);
  await page.getByRole("heading", { name: /^Ort: / }).click();
  await page.getByRole("link", { name: "Details zum Ort" }).click();
  await expect(page).toHaveURL(/\/places\/\d{8}\/figures$/);
  await expect(section(page, "Einwohner").getByRole("row")).toHaveCount(5);
  await expect(section(page, "Arbeitslosenquote")).toContainText(
    /Für Neuenkirchen.* nicht verfügbar\. Das Diagramm zeigt .+ \(Kreis\)\./,
  );
});

test("money and age are written with their unit", async ({ page }) => {
  await page.goto("/places/01002000/figures");
  await expect(row(page, "BIP je Einwohner", "Kiel")).toContainText("58.400 €");
  await expect(row(page, "Mittleres Alter", "Kiel")).toContainText(
    "40,1 Jahre",
  );
});

for (const key of ["99999999", "01002", "x", "%00"]) {
  test(`/places/${key} is not found`, async ({ page }) => {
    for (const path of [`/places/${key}`, `/places/${key}/figures`]) {
      const response = await page.goto(path);
      expect([400, 404], path).toContain(response?.status());
    }
  });
}

test("fits a narrow phone without sideways scrolling", async ({ page }) => {
  // The recorded numbers are shorter than the real ones, so this is narrower than most phones.
  await page.setViewportSize({ width: 320, height: 800 });
  for (const path of [
    "/places/01002000/figures",
    "/search?q=Neuenkirchen",
    "/market",
  ]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
