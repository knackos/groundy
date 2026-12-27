import {
  judgeAddresses,
  MAX_INPUT,
  parseAddressQuery,
  type Address,
} from "@/domain/address-query";
import { facilitiesAround } from "@/domain/facilities";
import type { LatLon } from "@/domain/geo";
import {
  combine,
  levelAround,
  type Noise,
  type NoiseBand,
  type NoiseKind,
} from "@/domain/noise";
import type { Climate, LocationReader } from "@/read/location-reader";
import { SourceFormatError } from "@/sources/format";
import {
  parseSurroundings,
  surroundingsQuery,
  type Surroundings,
} from "@/sources/overpass";
import { parsePhoton, photonUrl } from "@/sources/photon";
import {
  NOISE_LAYERS,
  noiseRequest,
  parseNoise,
  type NoisePeriod,
} from "@/sources/uba-noise";
import { createRequester, remember, SourceError } from "./request";

/** Long enough to reload a page or to go back without asking again. */
const MEMORY = { ttlMs: 10 * 60 * 1000, max: 200 };

/** Asks the public services. Use one instance for the whole app, so that their limits are kept. */
export class LiveLocationReader implements LocationReader {
  private readonly addresses = remember<Address[]>(MEMORY);
  private readonly surroundings = remember<Surroundings>(MEMORY);
  /** Eight layers for each point, and again for what is close to it. */
  private readonly noiseLayers = remember<NoiseBand | null>({
    ...MEMORY,
    max: 16 * MEMORY.max,
  });
  private readonly askPhoton;
  private readonly askOverpass;
  private readonly askNoise;

  constructor(
    private readonly options: {
      fetch: typeof globalThis.fetch;
      addressSearchUrl: string;
      overpassUrl: string;
      noiseUrl: string;
      readClimate: (point: LatLon) => Promise<Climate>;
      /** For failures that do not reject. */
      log: (error: unknown) => void;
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
    this.askNoise = createRequester({
      source: "uba",
      fetch,
      timeoutMs: 25_000, // a layer can take 20 s
      retryLate: false,
      perSecond: 2,
      perDay: 8000, // a page needs eight to sixteen
      maxWaiting: 24,
      maxBytes: 1_000_000,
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

  getClimate(point: LatLon) {
    return this.options.readClimate(point);
  }

  async getNoise(point: LatLon, kind: NoiseKind): Promise<Noise> {
    const level = (period: NoisePeriod) =>
      levelAround(async (withinMetres) =>
        combine(
          await Promise.all(
            NOISE_LAYERS[kind][period].map((layer) =>
              this.noiseAt(point, layer, period, withinMetres).catch(
                (error: unknown) => {
                  this.options.log(error);
                  return "failed" as const;
                },
              ),
            ),
          ),
        ),
      );
    const [day, night] = await Promise.all([level("day"), level("night")]);
    return { day, night };
  }

  private noiseAt(
    point: LatLon,
    layer: number,
    period: NoisePeriod,
    withinMetres: number,
  ): Promise<NoiseBand | null> {
    const key = `${layer},${withinMetres},${keyOf(point)}`;
    return this.noiseLayers(key, async () => {
      const answer = await this.askNoise(
        `${this.options.noiseUrl}/${layer}/query`,
        { method: "POST", body: noiseRequest(point, withinMetres) },
      );
      return understand("uba", (body) => parseNoise(body, period), answer);
    });
  }

  private around(point: LatLon): Promise<Surroundings> {
    return this.surroundings(keyOf(point), async () => {
      const answer = await this.askOverpass(this.options.overpassUrl, {
        method: "POST",
        body: new URLSearchParams({ data: surroundingsQuery(point) }),
      });
      return understand("overpass", parseSurroundings, answer);
    });
  }
}

const keyOf = ({ lat, lon }: LatLon) => `${lat.toFixed(5)},${lon.toFixed(5)}`;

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
