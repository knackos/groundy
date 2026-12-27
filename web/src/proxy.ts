import { NextResponse, type NextRequest } from "next/server";

/** The only other server a browser may contact: the map of the Federal Agency for Cartography. */
const MAP_HOST = "https://sgx.geodatenzentrum.de";

/** Sets a Content Security Policy with a fresh nonce. Next.js adds the nonce to its own scripts. */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  // React needs eval in development only, for readable error messages.
  const development =
    process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development}`,
    "style-src 'self' 'unsafe-inline'", // ECharts positions its tooltip with inline styles
    // For every page: moving on inside the app keeps the policy of the first page.
    `connect-src 'self' ${MAP_HOST}`,
    `img-src 'self' data: blob: ${MAP_HOST}`,
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join("; ");

  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: "/((?!_next/static|favicon.ico).*)",
};
