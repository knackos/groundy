import {
  judgeAddresses,
  MAX_INPUT,
  parseAddressQuery,
  type Address,
} from "@/domain/address-query";
import { facilitiesAround } from "@/domain/facilities";
import type { LatLon } from "@/domain/geo";
import type { LocationReader } from "@/read/location-reader";
import { SourceFormatError } from "@/sources/format";
import {
  parseSurroundings,
  surroundingsQuery,
  type Surroundings,
} from "@/sources/overpass";
import { parsePhoton, photonUrl } from "@/sources/photon";
import { createRequester, remember, SourceError } from "./request";

/** Long enough to reload a page or to go back without asking again. */
const MEMORY = { ttlMs: 10 * 60 * 1000, max: 200 };

/** Asks the public services. Use one instance for the whole app, so that their limits are kept. */
export class LiveLocationReader implements LocationReader {
  private readonly addresses = remember<Address[]>(MEMORY);
  private readonly surroundings = remember<Surroundings>(MEMORY);
  private readonly askPhoton;
  private readonly askOverpass;

  constructor(
    private readonly options: {
      fetch: typeof globalThis.fetch;
      addressSearchUrl: string;
      overpassUrl: string;
    },
  ) {
    const { fetch } = options;
    this.askPhoton = createRequester({
      source: "photon",
      fetch,
      timeoutMs: 5000,
      perSecond: 1,
      perDay: 5000,
      maxWaiting: 5,
      maxBytes: 1_000_000,
    });
    this.askOverpass = createRequester({
      source: "overpass",
      fetch,
      timeoutMs: 10_000,
      retryDelayMs: 2000, // it hands out a few slots per client, which take a moment to free up
      perSecond: 1,
      perDay: 2000,
      maxWaiting: 5,
      maxBytes: 5_000_000,
    });
  }

  async findAddresses(input: string, near?: LatLon) {
    if (!parseAddressQuery(input)) return [];
    const text = input.slice(0, MAX_INPUT);
    const found = await this.addresses(text, async () => {
      const url = photonUrl(this.options.addressSearchUrl, text);
      return understand("photon", parsePhoton, await this.askPhoton(url));
    });
    return judgeAddresses(text, found, near);
  }

  async getTownKey(point: LatLon) {
    return (await this.around(point)).townKey;
  }

  async getFacilities(point: LatLon, options: { exact: boolean }) {
    return facilitiesAround(point, (await this.around(point)).objects, options);
  }

  private around(point: LatLon): Promise<Surroundings> {
    const key = `${point.lat.toFixed(5)},${point.lon.toFixed(5)}`;
    return this.surroundings(key, async () => {
      const answer = await this.askOverpass(this.options.overpassUrl, {
        method: "POST",
        body: new URLSearchParams({ data: surroundingsQuery(point) }),
      });
      return understand("overpass", parseSurroundings, answer);
    });
  }
}

function understand<T>(
  source: string,
  parse: (body: string) => T,
  body: string,
): T {
  try {
    return parse(body);
  } catch (error) {
    const reason =
      error instanceof SourceFormatError ? error.message : "unusable answer";
    throw new SourceError(`${source}: ${reason}`);
  }
}
