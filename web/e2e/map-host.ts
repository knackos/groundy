import type { Page } from "@playwright/test";

const MAP_HOST = "https://sgx.geodatenzentrum.de";
const EMPTY_STYLE = { version: 8, sources: {}, layers: [] };

/** Answers in place of the map server, so that no test contacts it. Gives the requested addresses. */
export async function fakeMapHost(
  page: Page,
  style: object | null = EMPTY_STYLE,
): Promise<string[]> {
  const requested: string[] = [];
  await page.route(`${MAP_HOST}/**`, (route) => {
    const url = route.request().url();
    requested.push(url);
    return style && url.includes("/styles/")
      ? route.fulfill({ json: style })
      : route.abort();
  });
  return requested;
}
