import { expect, test, type Page } from "@playwright/test";
import { fakeMapHost } from "./map-host";

const ADDRESS = "Leopoldstraße 50, 80802 München";
const PATH = `/location/details?lat=48.14020&lon=11.56000&address=${encodeURIComponent(ADDRESS)}`;
const map = (page: Page) => page.getByRole("region", { name: "Karte" }).first();
const canvas = (page: Page) => page.locator(".maplibregl-canvas");
const numbers = (page: Page) => page.locator(".map-number");
const rows = (page: Page) =>
  page
    .getByRole("region", { name: "Im Umkreis von 500 m" })
    .getByRole("listitem");
const failed = (page: Page) =>
  page.getByText("Die Karte kann derzeit nicht angezeigt werden.");

test("the map marks the property and numbers what the list numbers", async ({
  page,
}) => {
  const requested = await fakeMapHost(page);
  await page.goto(PATH);
  await expect(canvas(page)).toBeVisible();
  await expect(page.locator(".map-property")).toHaveCount(1);
  await expect(rows(page)).toHaveCount(6);
  const numbered = rows(page).filter({ hasText: /^\d/ });
  await expect(numbers(page)).toHaveCount(await numbered.count());
  // The first one lies on top and therefore comes last.
  await expect(numbers(page)).toHaveText(["3", "2", "1"]);
  // The list says the same, so screen readers can leave the markers out.
  for (const marker of await numbers(page).all()) {
    await expect(marker).toHaveAttribute("aria-hidden", "true");
  }
  expect(requested[0]).toContain("bm_web_gry.json");
  await expect(failed(page)).toBeHidden();
});

test("names the source of the map and who sees the visitor", async ({
  page,
}) => {
  await fakeMapHost(page);
  await page.goto(PATH);
  await expect(page.getByRole("link", { name: "BKG" })).toHaveAttribute(
    "href",
    "https://www.bkg.bund.de",
  );
  // The climate data further down has the same licence.
  const map = page.locator("section", {
    has: page.getByRole("link", { name: "BKG" }),
  });
  await expect(map.getByRole("link", { name: "CC BY 4.0" })).toHaveAttribute(
    "href",
    "https://creativecommons.org/licenses/by/4.0/",
  );
  await expect(
    page.getByText(/© GeoBasis-DE \/ BKG \(\d{4}\) CC BY 4\.0/),
  ).toBeVisible();
  await expect(
    page.getByText(/direkt vom Bundesamt für Kartographie und Geodäsie/),
  ).toContainText("IP-Adresse");
});

test("a tap offers the surroundings of that point and opens nothing yet", async ({
  page,
}) => {
  await fakeMapHost(page);
  await page.goto(PATH);
  await expect(numbers(page)).toHaveCount(3);
  const link = page.getByRole("link", {
    name: "Umgebung dieses Punktes anzeigen",
  });
  await expect(link).toBeHidden();
  await canvas(page).click({ position: { x: 40, y: 60 } });
  await expect(link).toBeVisible();
  await expect(page.locator(".map-picked")).toHaveCount(1);
  expect(new URL(page.url()).searchParams.get("address")).toBe(ADDRESS);

  await link.click();
  await expect(page).toHaveURL(
    /\/location\/details\?lat=48\.\d{5}&lon=11\.\d{5}$/,
  );
  await expect(page.getByText("Lage: auf der Karte gewählt")).toBeVisible();
  await expect(page.locator(".map-picked")).toHaveCount(0);
  await expect(canvas(page)).toBeVisible();
});

test("without the map server the list stays", async ({ page }) => {
  await fakeMapHost(page, null);
  await page.goto(PATH);
  await expect(failed(page)).toBeVisible();
  await expect(rows(page)).toHaveCount(6);
});

test("a map without its tiles is no map", async ({ page }) => {
  await fakeMapHost(page, {
    version: 8,
    sources: {
      base: {
        type: "vector",
        url: "https://sgx.geodatenzentrum.de/tiles.json",
      },
    },
    layers: [
      { id: "roads", type: "line", source: "base", "source-layer": "roads" },
    ],
  });
  await page.goto(PATH);
  await expect(failed(page)).toBeVisible();
});

test("without WebGL the page says that there is no map", async ({ page }) => {
  await fakeMapHost(page);
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto(PATH);
  await expect(failed(page)).toBeVisible();
  await expect(rows(page)).toHaveCount(6);
});

test("follows the choice between light and dark", async ({ page }) => {
  const requested = await fakeMapHost(page);
  await page.goto(PATH);
  await expect(numbers(page)).toHaveCount(3);
  await page.getByLabel("Dunkel").check();
  await expect.poll(() => requested.at(-1)).toContain("bm_web_drk.json");
  await expect(numbers(page)).toHaveCount(3);
  await expect(failed(page)).toBeHidden();
});

test("copes with facilities that arrive while the colours change", async ({
  page,
}) => {
  await fakeMapHost(page);
  let showDark = () => {};
  const released = new Promise<void>((resolve) => (showDark = resolve));
  await page.route("**/bm_web_drk.json", async (route) => {
    await released;
    await route.fulfill({ json: { version: 8, sources: {}, layers: [] } });
  });
  await page.goto("/location/details?lat=52.51860&lon=13.37620", {
    waitUntil: "commit",
  });
  await expect(page.locator(".map-property")).toHaveCount(1);
  await expect(rows(page)).toHaveCount(0);
  const asked = page.waitForRequest("**/bm_web_drk.json");
  await page.getByLabel("Dunkel").check();
  await asked;
  await expect(rows(page)).toHaveCount(6);
  await page.waitForTimeout(300);
  showDark();
  await expect(numbers(page)).not.toHaveCount(0);
  await expect(page.locator(".map-property")).toHaveCount(1);
  await expect(rows(page)).toHaveCount(6);
});

test("loads after coming from the search page", async ({ page }) => {
  await fakeMapHost(page);
  await page.goto("/search?q=Hauptstraße 5 Neuenkirchen");
  await page.getByRole("link", { name: /^Hauptstraße 5, 29643/ }).click();
  await expect(page).toHaveURL(/\/location\?/);
  await page.getByRole("heading", { name: "Lage und Umwelt" }).click();
  await page.getByRole("link", { name: "Details zu Lage und Umwelt" }).click();
  await expect(page).toHaveURL(/\/location\/details\?/);
  await expect(canvas(page)).toBeVisible();
  await expect(page.locator(".map-property")).toHaveCount(1);
});

test("the zoom buttons have German names", async ({ page }) => {
  await fakeMapHost(page);
  await page.goto(PATH);
  await page.getByRole("button", { name: "Vergrößern" }).focus();
  await page.keyboard.press("Enter");
  await expect(map(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Verkleinern" })).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  test("one finger scrolls the page past the map", async ({ page }) => {
    await fakeMapHost(page);
    await page.goto(PATH);
    await expect(numbers(page)).toHaveCount(3);
    const box = await canvas(page).boundingBox();
    if (!box) throw new Error("the map has no size");
    const x = box.x + 40;
    const y = box.y + box.height / 2;
    const session = await page.context().newCDPSession(page);
    const touch = (type: string, moved?: number) =>
      session.send("Input.dispatchTouchEvent", {
        type: type as "touchStart",
        touchPoints: moved === undefined ? [] : [{ x, y: y - moved }],
      });
    await touch("touchStart", 0);
    for (let moved = 20; moved <= 300; moved += 20) {
      await touch("touchMove", moved);
    }
    await touch("touchEnd");
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(150);
  });
});
