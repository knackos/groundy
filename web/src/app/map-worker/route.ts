import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Part of the build, so the server needs no access to the package.
export const dynamic = "force-static";

const WORKER = "node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs";

/**
 * The worker of the map library. The policy of the site allows workers only from our own server.
 * Intentionally public: this is a file of an open source package, and the route takes no input.
 */
export async function GET(): Promise<Response> {
  return new Response(await readFile(join(process.cwd(), WORKER), "utf8"), {
    headers: { "Content-Type": "text/javascript; charset=utf-8" },
  });
}
