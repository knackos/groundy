import { expect, test, type Page } from "@playwright/test";
import { fakeMapHost } from "./map-host";

test.beforeEach(async ({ page }) => {
  await fakeMapHost(page);
});

const HOUSE = "?lat=48.15780&lon=11.58533&address=";
const NOTHING_RECORDED = "?lat=54.32000&lon=10.13000&address=";
const open = (page: Page, query: string) =>
  page.goto(
    `/location/details${query.replace(/address=(.*)$/, (_, text: string) => `address=${encodeURIComponent(text)}`)}`,
  );
const facilities = (page: Page) =>
  page.getByRole("region", { name: "Im Umkreis von 500 m" });
const environment = (page: Page) =>
  page.getByRole("region", { name: "Umwelt" });
const tile = (page: Page, name: string) =>
  environment(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
const heading = (page: Page) => page.getByRole("heading", { level: 1 });

test("an address shows how exact it is, its town and what is around", async ({
  page,
}) => {
  await open(page, `${HOUSE}Leopoldstraße 50, 80802 München`);
  await expect(heading(page)).toHaveText("Leopoldstraße 50, 80802 München");
  await expect(page.getByText("Lage: auf die Hausnummer genau")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Zahlen zum Ort: München" }),
  ).toHaveAttribute("href", "/places/09162000/figures");

  const rows = facilities(page).getByRole("listitem");
  await expect(rows).toHaveCount(6);
  const texts = await rows.allTextContents();
  expect(texts[0]).toMatch(/^1\s*Großes Gebäude \(\d+ Etagen\) 150\sm$/);
  for (const text of texts.slice(1))
    expect(text).toMatch(/^–.*nicht gefunden$/);
  await expect(facilities(page)).toContainText("Einträge können fehlen");
  await expect(
    facilities(page).getByRole("link", { name: /OpenStreetMap/ }),
  ).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex/,
  );
});

test("an unknown house number is named and does not look exact", async ({
  page,
}) => {
  await open(
    page,
    "?lat=48.15640&lon=11.58419&address=Leopoldstraße 5000, 80802 München",
  );
  await expect(heading(page)).toHaveText("Leopoldstraße, 80802 München");
  await expect(page.getByText("Hausnummer 5000 nicht gefunden.")).toBeVisible();
  await expect(
    page.getByText(
      "Lage: nur auf die Straße genau. Entfernungen sind ab dem markierten Punkt gemessen.",
    ),
  ).toBeVisible();
});

test("facilities are numbered by distance", async ({ page }) => {
  await open(page, "?lat=48.14020&lon=11.56000");
  const numbered = facilities(page)
    .getByRole("listitem")
    .filter({ hasText: /^\d/ });
  await expect(numbered).toHaveCount(3);
  const texts = await numbered.allTextContents();
  expect(texts.map((text) => text[0])).toEqual(["1", "2", "3"]);
  expect(texts[1]).toContain("· 2 gefunden");
  const metres = texts.map((text) => Number(/(\d+)\sm$/.exec(text)?.[1]));
  expect(metres).toEqual(metres.toSorted((a, b) => a - b));
  expect(metres[2]).toBeLessThanOrEqual(500);
});

test("another stretch of the same street is still that street", async ({
  page,
}) => {
  await open(
    page,
    "?lat=48.15980&lon=11.58490&address=Leopoldstraße 5000, 80802 München",
  );
  await expect(page.getByText(/Lage: nur auf die Straße genau/)).toBeVisible();
});

test("a point from the map gets the name of its town", async ({ page }) => {
  await open(page, "?lat=48.14100&lon=11.56100");
  await expect(heading(page)).toHaveText("Gewählter Punkt in München");
  await expect(page.getByText("Lage: auf der Karte gewählt")).toBeVisible();
  await expect(facilities(page)).toContainText("Bahnstrecke");
});

for (const [name, query] of [
  ["an invented address", `${HOUSE}Schloss Traumblick`],
  [
    "an address whose point was changed",
    "?lat=48.14100&lon=11.56100&address=Leopoldstraße 50, 80802 München",
  ],
  ["markup", `${HOUSE}<script>alert(1)</script>`],
  ["an address that cannot be looked up", `${HOUSE}Störungsweg 1`],
] as const) {
  test(`${name} does not look exact`, async ({ page }) => {
    await open(page, query);
    await expect(heading(page)).toHaveText(query.split("address=")[1] ?? "");
    await expect(page.getByText("Lage: Genauigkeit unbekannt")).toBeVisible();
    await expect(facilities(page).getByRole("listitem")).toHaveCount(6);
  });
}

test("a failed source is not the same as nothing found", async ({ page }) => {
  await open(page, `${NOTHING_RECORDED}Holstenstraße, 24103 Kiel`);
  await expect(heading(page)).toHaveText("Holstenstraße, 24103 Kiel");
  await expect(facilities(page)).toContainText("Daten derzeit nicht verfügbar");
  await expect(page.getByText("nicht gefunden")).toHaveCount(0);
});

test("a point outside Germany says so instead of listing anything", async ({
  page,
}) => {
  await open(page, "?lat=55.00000&lon=7.00000");
  await expect(heading(page)).toHaveText("Gewählter Punkt");
  await expect(facilities(page)).toContainText(
    "Dieser Punkt liegt außerhalb Deutschlands.",
  );
  await expect(facilities(page).getByRole("listitem")).toHaveCount(0);
});

test("five tiles show sun, precipitation, wind and noise", async ({ page }) => {
  await open(page, `${HOUSE}Leopoldstraße 50, 80802 München`);
  await expect(tile(page, "Lärm Straße")).toContainText("60–64 dB");
  await expect(environment(page).getByRole("heading", { level: 3 })).toHaveText(
    ["Sonne", "Niederschlag", "Wind", "Lärm Schiene", "Lärm Straße"],
  );
  await expect(tile(page, "Sonne")).toContainText("1.256 kWh/m² im Jahr");
  await expect(tile(page, "Sonne")).toContainText(
    "Durchschnitt in Deutschland: 1.145 kWh/m²",
  );
  await expect(tile(page, "Niederschlag")).toContainText("940 mm im Jahr");
  await expect(tile(page, "Wind")).toContainText(
    /\d,\d\sm\/s im Mittel, 10\sm über dem Boden/,
  );
  for (const name of ["Sonne", "Niederschlag", "Wind"]) {
    await expect(tile(page, name)).toContainText("Mittel der Jahre 2016–2025");
    await expect(
      tile(page, name).getByRole("link", { name: "Deutscher Wetterdienst" }),
    ).toHaveAttribute("href", "https://www.dwd.de/");
  }
  await expect(tile(page, "Lärm Straße")).toContainText(
    "Nacht (LNight): 50–54 dB",
  );
  await expect(tile(page, "Lärm Straße")).not.toContainText("nicht kartiert");
  await expect(tile(page, "Lärm Straße")).not.toContainText("Umkreis");
  await expect(
    tile(page, "Lärm Straße").getByRole("link", { name: "Umweltbundesamt" }),
  ).toBeVisible();
});

test("on the coast a tile says that its value is missing or a neighbour's", async ({
  page,
}) => {
  await open(page, "?lat=54.18000&lon=12.08000");
  await expect(tile(page, "Sonne")).toContainText(
    "Für diesen Punkt liegt kein Wert vor.",
  );
  await expect(tile(page, "Sonne")).toContainText(
    "Durchschnitt in Deutschland: 1.145 kWh/m²",
  );
  await expect(tile(page, "Wind")).toContainText(
    /Wert des nächsten Feldes, etwa 700\sm entfernt\./,
  );
  await expect(tile(page, "Niederschlag")).toContainText(/\d+\smm im Jahr/);
  await expect(tile(page, "Niederschlag")).not.toContainText("Feldes");
});

test("a place that is not mapped does not look quiet", async ({ page }) => {
  await open(page, "?lat=48.14020&lon=11.56000");
  for (const name of ["Lärm Schiene", "Lärm Straße"]) {
    await expect(tile(page, name)).toContainText(
      "Ganzer Tag (LDEN): nicht kartiert",
    );
    await expect(tile(page, name)).toContainText(
      "Nicht kartiert heißt nicht leise",
    );
  }
});

test("a level from beside the house says so", async ({ page }) => {
  await open(page, "?lat=53.56081&lon=9.95616");
  await expect(tile(page, "Lärm Straße")).toContainText(
    /Ganzer Tag \(LDEN\): 65–69\sdB \(höchster Wert im Umkreis von 10\sm\)/,
  );
  await expect(tile(page, "Lärm Straße")).toContainText(
    /Nacht \(LNight\): 60–64\sdB \(höchster Wert im Umkreis von 10\sm\)/,
  );
  await expect(tile(page, "Lärm Straße")).not.toContainText("nicht kartiert");
  await expect(tile(page, "Lärm Schiene")).toContainText("nicht kartiert");
});

test("a failed noise layer takes only its own line away", async ({ page }) => {
  await open(page, "?lat=52.51860&lon=13.37620");
  await expect(tile(page, "Lärm Straße")).toContainText(
    "Ganzer Tag (LDEN): 55–59 dB",
  );
  await expect(tile(page, "Lärm Straße")).toContainText(
    "Nacht (LNight): nicht verfügbar",
  );
  await expect(tile(page, "Lärm Straße")).not.toContainText("nicht kartiert");
  await expect(tile(page, "Lärm Schiene")).toContainText("nicht kartiert");
});

test("environment data that failed never reads like good news", async ({
  page,
}) => {
  await open(page, `${NOTHING_RECORDED}Holstenstraße, 24103 Kiel`);
  await expect(tile(page, "Lärm Straße")).toContainText(
    "Nacht (LNight): nicht verfügbar",
  );
  await expect(tile(page, "Sonne")).toContainText(
    "Daten derzeit nicht verfügbar",
  );
  await expect(environment(page).getByText("nicht kartiert")).toHaveCount(0);
  await expect(heading(page)).toHaveText("Holstenstraße, 24103 Kiel");
});

test("outside Germany there are no environment tiles", async ({ page }) => {
  await open(page, "?lat=55.00000&lon=7.00000");
  await expect(environment(page)).toContainText(
    "Dieser Punkt liegt außerhalb Deutschlands.",
  );
  await expect(environment(page).getByRole("listitem")).toHaveCount(0);
});

for (const query of ["", "?lat=x&lon=y", "?lat=48.85&lon=2.35"]) {
  test(`/location${query} is not found`, async ({ page }) => {
    for (const path of ["/location", "/location/details"]) {
      const response = await page.goto(`${path}${query}`);
      expect(response?.status(), path).toBe(404);
      await expect(page.getByText("Seite nicht gefunden")).toBeVisible();
    }
  });
}

test("fits a narrow phone without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, `${HOUSE}Leopoldstraße 50, 80802 München`);
  await expect(facilities(page).getByRole("listitem")).toHaveCount(6);
  await expect(tile(page, "Lärm Straße")).toContainText("dB");
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(320);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the address page is complete", async ({ page }) => {
    await open(page, `${HOUSE}Leopoldstraße 50, 80802 München`);
    await expect(heading(page)).toBeVisible();
    await expect(facilities(page).getByRole("listitem")).toHaveCount(6);
    await expect(facilities(page).getByText("Tankstelle")).toBeVisible();
    await expect(tile(page, "Sonne")).toContainText("1.256");
    await expect(tile(page, "Lärm Straße")).toContainText("60–64 dB");
  });
});

test("the details lead back to the overview of the same address", async ({
  page,
}) => {
  const query = `${HOUSE}Leopoldstraße 50, 80802 München`;
  await open(page, query);
  await page.getByRole("link", { name: "Zum Überblick" }).click();
  await expect(page).toHaveURL(/\/location\?lat=48\.15780&lon=11\.58533&/);
  expect(new URL(page.url()).searchParams.get("address")).toBe(
    "Leopoldstraße 50, 80802 München",
  );
});
