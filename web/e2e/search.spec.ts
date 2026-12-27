import { expect, test, type Page } from "@playwright/test";

const search = async (page: Page, query: string) => {
  await page.getByLabel("Ort oder Postleitzahl").fill(query);
  await page.getByRole("button", { name: "Suchen" }).click();
};
const hits = (page: Page) =>
  page.getByRole("region", { name: "Ortssuche" }).getByRole("listitem");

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
  await expect(page.getByLabel("Ort oder Postleitzahl")).toHaveValue("01945");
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
  await expect(page.getByText("Kein Ort gefunden.")).toBeVisible();
});

test("an empty search only shows the form", async ({ page }) => {
  await page.goto("/search");
  await expect(page.getByLabel("Ort oder Postleitzahl")).toBeVisible();
  await expect(page.getByText("Kein Ort gefunden.")).toBeHidden();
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
    await expect(page.getByText("Kein Ort gefunden.")).toBeVisible();
  });
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the search works", async ({ page }) => {
    await page.goto("/search");
    await search(page, "kiel");
    await expect(page).toHaveURL(/\/places\/01002000$/);
  });
});
