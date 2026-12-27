const TIMEOUT_MS = 30_000;
const MAX_ATTEMPTS = 3;

export type DownloadDependencies = {
  fetch: typeof fetch;
  retryDelayMs?: number;
  timeoutMs?: number;
};

export class HttpError extends Error {
  override name = "HttpError";
  constructor(readonly status: number) {
    super(`HTTP status ${status}`);
  }
}

/** Fetches a file, with a time limit and up to three attempts for problems that can pass. */
export async function download(
  url: string,
  deps: DownloadDependencies,
): Promise<Uint8Array> {
  const { retryDelayMs = 1000 } = deps;
  for (let attempt = 1; ; attempt++) {
    const problem = await attemptDownload(url, deps);
    if ("body" in problem) return problem.body;
    if (!problem.retry || attempt === MAX_ATTEMPTS) throw problem.error;
    const delay = retryDelayMs * 2 ** (attempt - 1);
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}

async function attemptDownload(
  url: string,
  { fetch, timeoutMs = TIMEOUT_MS }: DownloadDependencies,
): Promise<{ body: Uint8Array } | { error: Error; retry: boolean }> {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.ok) {
      return { body: new Uint8Array(await response.arrayBuffer()) };
    }
    return {
      error: new HttpError(response.status),
      retry: response.status === 429 || response.status >= 500,
    };
  } catch (error) {
    // Unreachable, timed out or cut off while reading.
    const message = error instanceof Error ? error.message : String(error);
    return { error: new Error(message), retry: true };
  }
}
