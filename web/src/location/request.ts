const DAY_MS = 24 * 60 * 60 * 1000;
const USER_AGENT = "location-lookup/1.0";

/** Its message names the source and the reason, never what was asked: that would end up in the log. */
export class SourceError extends Error {
  override name = "SourceError";
}

export type Requester = (url: string, init?: RequestInit) => Promise<string>;

/**
 * Asks one outside service. A visitor is waiting, so there is a short time limit and one retry at
 * most. The limits hold for the whole app and count every attempt.
 */
export function createRequester({
  source,
  fetch,
  timeoutMs,
  retryDelayMs = 500,
  retryLate = true,
  perSecond,
  perDay,
  maxWaiting,
  maxBytes,
}: {
  source: string;
  fetch: typeof globalThis.fetch;
  timeoutMs: number;
  retryDelayMs?: number;
  /** Whether to ask again after the time limit, which doubles the wait. */
  retryLate?: boolean;
  perSecond: number;
  perDay: number;
  /** Requests above this number are turned away at once. */
  maxWaiting: number;
  maxBytes: number;
}): Requester {
  const fail = (reason: string) => new SourceError(`${source}: ${reason}`);
  let day = 0;
  let today = 0;
  let nextStart = 0;
  let waiting = 0;

  async function takeTurn() {
    const now = Date.now();
    if (Math.floor(now / DAY_MS) !== day) {
      day = Math.floor(now / DAY_MS);
      today = 0;
    }
    if (today >= perDay) throw fail("daily limit reached");
    const delay = nextStart - now;
    if (delay > 0 && waiting >= maxWaiting) {
      throw fail("too many requests waiting");
    }
    today++;
    nextStart = Math.max(now, nextStart) + 1000 / perSecond;
    if (delay <= 0) return;
    waiting++;
    await sleep(delay);
    waiting--;
  }

  async function attempt(
    url: string,
    init: RequestInit,
  ): Promise<{ text: string } | { error: SourceError; retry: boolean }> {
    await takeTurn();
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, timeoutMs);
    try {
      const headers = new Headers(init.headers);
      headers.set("User-Agent", USER_AGENT);
      const response = await fetch(url, {
        ...init,
        headers,
        signal: controller.signal,
      });
      if (!response.ok) {
        const { status } = response;
        return {
          error: fail(`HTTP status ${status}`),
          retry: status === 429 || status >= 500,
        };
      }
      const text = await readText(response, maxBytes);
      return text === null
        ? { error: fail("the answer is too large"), retry: false }
        : { text };
    } catch {
      const late = controller.signal.aborted;
      return {
        error: fail(`no answer${late ? " in time" : ""}`),
        retry: !late || retryLate,
      };
    } finally {
      clearTimeout(timer);
      // Drops the rest of an answer that was not read to its end.
      controller.abort();
    }
  }

  return async (url, init = {}) => {
    const first = await attempt(url, init);
    if ("text" in first) return first.text;
    if (!first.retry) throw first.error;
    await sleep(retryDelayMs);
    const second = await attempt(url, init);
    if ("text" in second) return second.text;
    throw second.error;
  };
}

/**
 * Keeps results for a while, in memory only. Simultaneous requests for the same key share one.
 * Failures are not kept.
 */
export function remember<T>({ ttlMs, max }: { ttlMs: number; max: number }) {
  const entries = new Map<string, { value: Promise<T>; until: number }>();
  return (key: string, load: () => Promise<T>): Promise<T> => {
    const known = entries.get(key);
    if (known && known.until > Date.now()) return known.value;

    const entry = { value: load(), until: Date.now() + ttlMs };
    entries.delete(key);
    entries.set(key, entry);
    entry.value.catch(() => {
      if (entries.get(key) === entry) entries.delete(key);
    });
    const [oldest] = entries.keys();
    if (entries.size > max && oldest !== undefined) entries.delete(oldest);
    return entry.value;
  };
}

/** `null` as soon as the answer has more than `maxBytes`. */
async function readText(
  response: Response,
  maxBytes: number,
): Promise<string | null> {
  const decoder = new TextDecoder();
  const reader = response.body?.getReader();
  let text = "";
  let bytes = 0;
  for (;;) {
    const part = await reader?.read();
    if (!part || part.done) return text + decoder.decode();
    bytes += part.value.byteLength;
    if (bytes > maxBytes) return null;
    text += decoder.decode(part.value, { stream: true });
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
