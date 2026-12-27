import { expect, test, type Page } from "@playwright/test";
import { fakeMapHost } from "./map-host";

test.beforeEach(async ({ page }) => {
  await fakeMapHost(page);
});

const search = async (page: Page, query: string) => {
  await page.getByLabel("Ort, Postleitzahl oder Adresse").fill(query);
  await page.getByRole("button", { name: "Suchen" }).click();
};
const hits = (page: Page) =>
  page.getByRole("region", { name: "Ortssuche" }).getByRole("listitem");
const group = (page: Page, name: string) =>
  page.getByRole("list", { name, exact: true }).getByRole("listitem");

test("a postcode with one municipality leads straight to it", async ({
  page,
}) => {
  await page.goto("/");
  await search(page, "80331");
  await expect(page).toHaveURL(/\/places\/09162000$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "München, Landeshauptstadt",
  );
});

test("a shared postcode lets the visitor choose", async ({ page }) => {
  await page.goto("/");
  await search(page, "01945");
  await expect(hits(page)).toHaveCount(11);
  await expect(page.getByLabel("Ort, Postleitzahl oder Adresse")).toHaveValue(
    "01945",
  );
  const source = page.getByRole("link", { name: /OpenStreetMap/ });
  await expect(source).toContainText("ODbL");
  await hits(page).first().getByRole("link").click();
  await expect(page).toHaveURL(/\/places\/12066\d{3}$/);
});

test("places of the same name show district and state", async ({ page }) => {
  await page.goto("/search?q=Neuenkirchen");
  await expect(hits(page)).toHaveCount(11);
  await expect(hits(page).filter({ hasText: "Diepholz" })).toHaveText(
    /^Neuenkirchen.*Diepholz, Niedersachsen$/,
  );
  const texts = await hits(page).allTextContents();
  for (const text of texts) expect(text).toMatch(/, [A-Z]/);
});

test("says when nothing was found", async ({ page }) => {
  await page.goto("/search?q=Xyzstadt");
  await expect(page.getByText("Nichts gefunden.")).toBeVisible();
});

test("an empty search only shows the form", async ({ page }) => {
  await page.goto("/search");
  await expect(page.getByLabel("Ort, Postleitzahl oder Adresse")).toBeVisible();
  await expect(page.getByText("Nichts gefunden.")).toBeHidden();
});

for (const [name, query] of [
  ["wildcards", "?q=%25"],
  ["a very long text", `?q=${"a".repeat(10_000)}`],
  ["several values", "?q=Xyzstadt&q=80331"],
  ["markup", "?q=%3Cscript%3Ealert(1)%3C/script%3E"],
] as const) {
  test(`copes with ${name}`, async ({ page }) => {
    const response = await page.goto(`/search${query}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByText("Nichts gefunden.")).toBeVisible();
  });
}

test("a complete address leads straight to its page", async ({ page }) => {
  await page.goto("/");
  await search(page, "Leopoldstraße 50, 80802 München");
  await expect(page).toHaveURL(/\/location\?lat=48\.15780&lon=11\.58533&/);
  expect(new URL(page.url()).searchParams.get("address")).toBe(
    "Leopoldstraße 50, 80802 München",
  );
});

test("a street that does not exist is not replaced by a similar one", async ({
  page,
}) => {
  await page.goto("/search");
  await search(page, "Musterstraße 12, 24103 Kiel");
  await expect(group(page, "Orte")).toHaveCount(1);
  await expect(group(page, "Orte")).toContainText("Kiel, Landeshauptstadt");
  await expect(group(page, "Ähnliche Adressen").first()).toContainText(
    "Wilhelminenstraße 12, 24103 Kiel",
  );
  await expect(group(page, "Adressen")).toHaveCount(0);
  await expect(page).toHaveURL(/\/search\?/);
  await expect(
    page.getByText("Adressen: © OpenStreetMap-Mitwirkende (ODbL)"),
  ).toBeVisible();
});

test("the same address in several towns lets the visitor choose", async ({
  page,
}) => {
  await page.goto("/search?q=Hauptstraße 5 Neuenkirchen");
  await expect(group(page, "Adressen")).toHaveCount(3);
  await expect(group(page, "Adressen").nth(1)).toHaveText(
    /^Hauptstraße 5, 17498 Neuenkirchen .*Mecklenburg-Vorpommern$/,
  );
  await group(page, "Adressen").first().getByRole("link").click();
  await expect(page).toHaveURL(/\/location\?lat=53\.03/);
});

test("a town with its state leads straight to it", async ({ page }) => {
  await page.goto("/search?q=Kiel Schleswig-Holstein");
  await expect(page).toHaveURL(/\/places\/01002000$/);
});

test("towns are still found when the address search is down", async ({
  page,
}) => {
  const response = await page.goto("/search?q=Störungsweg 1");
  expect(response?.status()).toBe(200);
  await expect(
    page.getByText("Adressen können derzeit nicht gesucht werden."),
  ).toBeVisible();
  await expect(page.getByText("Nichts gefunden.")).toBeHidden();
  await page.goto("/search?q=80331");
  await expect(page).toHaveURL(/\/places\/09162000$/);
});

test("results are not for search engines", async ({ page }) => {
  await page.goto("/search?q=Xyzstadt");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex/,
  );
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the search works", async ({ page }) => {
    await page.goto("/search");
    await search(page, "kiel");
    await expect(page).toHaveURL(/\/places\/01002000$/);
    await page.goto("/search");
    await search(page, "Leopoldstraße 50, 80802 München");
    await expect(page).toHaveURL(/\/location\?/);
  });
});
