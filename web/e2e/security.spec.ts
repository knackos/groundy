import { expect, test } from "@playwright/test";

test("answers carry the security headers", async ({ request }) => {
  const first = (await request.get("/")).headers();
  const policy = first["content-security-policy"] ?? "";
  for (const directive of [
    "default-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "style-src 'self' 'unsafe-inline'",
  ]) {
    expect(policy).toContain(directive);
  }
  const scripts = /script-src ([^;]*)/.exec(policy)?.[1] ?? "";
  expect(scripts).toMatch(/'nonce-[\w+/=-]{20,}'/);
  expect(scripts).not.toContain("unsafe");

  expect(first["x-content-type-options"]).toBe("nosniff");
  expect(first["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  for (const feature of ["camera", "microphone", "geolocation"]) {
    expect(first["permissions-policy"]).toContain(`${feature}=()`);
  }
  expect(first).not.toHaveProperty("x-powered-by");

  const second = (await request.get("/")).headers();
  expect(second["content-security-policy"]).not.toBe(policy);
});

for (const path of [
  "/",
  "/indicators/mortgage-rate",
  "/places/01002000",
  "/indicators/x",
  "/x/y",
]) {
  test(`${path} respects the policy and loads nothing from elsewhere`, async ({
    page,
    baseURL,
  }) => {
    const problems: string[] = [];
    page.on("console", (message) => {
      if (/content security policy/i.test(message.text())) {
        problems.push(message.text());
      }
    });
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("request", (request) => {
      const { protocol, origin } = new URL(request.url());
      if (protocol !== "data:" && origin !== baseURL) {
        problems.push(request.url());
      }
    });
    await page.goto(path);
    if (path === "/" || /mortgage-rate|places/.test(path)) {
      const chart = page.locator(".chart-canvas").first();
      await expect(chart.locator("svg")).toBeVisible();
      // The tooltip uses inline styles. A chart that is still being set up misses the mouse.
      await expect(async () => {
        await page.mouse.move(0, 0);
        await chart.hover();
        await expect(chart).toContainText(/, .* \d{4}: /, { timeout: 500 });
      }).toPass({ timeout: 10_000 });
    } else {
      await expect(page.getByText("Seite nicht gefunden")).toBeVisible();
    }
    await page.waitForLoadState("networkidle");
    expect(problems).toEqual([]);
  });
}
