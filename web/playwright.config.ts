import { defineConfig, devices } from "@playwright/test";

const url = (port: number) => `http://127.0.0.1:${port}`;
const start = (port: number) => `pnpm exec next start -H 127.0.0.1 -p ${port}`;
// Not by polling the address: on WSL a connection to a closed port can hang for minutes.
const wait = { stdout: /Ready in/ };
const env = { MARKET_DATA: "fixture", DATABASE_READ_URL: "" };

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  use: { ...devices["Desktop Chrome"], locale: "de-DE" },
  projects: [
    {
      name: "app",
      testIgnore: "source-failure.spec.ts",
      use: { baseURL: url(3100) },
    },
    {
      name: "source-failure",
      testMatch: "source-failure.spec.ts",
      use: { baseURL: url(3101) },
    },
  ],
  // Started one after the other, so the second server uses the build of the first.
  webServer: [
    {
      command: `pnpm exec next build && ${start(3100)}`,
      wait,
      timeout: 120_000,
      env,
    },
    {
      command: start(3101),
      wait,
      env: { ...env, FIXTURE_FAIL: "gdp_growth" },
    },
  ],
});
