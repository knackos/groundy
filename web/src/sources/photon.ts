import { z } from "zod";
import type { Address } from "@/domain/address-query";
import { parseJsonBody, SourceFormatError } from "./format";

/** Germany as west, south, east, north. */
const GERMANY = "5.8,47.2,15.1,55.1";

const answerSchema = z.object({
  type: z.literal("FeatureCollection"),
  features: z.array(
    z.object({
      geometry: z.object({
        coordinates: z.tuple([z.number(), z.number()]),
      }),
      properties: z.object({
        type: z.string(),
        name: z.string().optional(),
        street: z.string().optional(),
        housenumber: z.string().optional(),
        postcode: z.string().optional(),
        city: z.string().optional(),
        district: z.string().optional(),
        state: z.string().optional(),
        countrycode: z.string().optional(),
      }),
    }),
  ),
});

export function photonUrl(base: string, input: string): string {
  const url = new URL(base);
  url.search = new URLSearchParams([
    ["q", input],
    ["lang", "de"],
    ["limit", "20"],
    ["layer", "house"],
    ["layer", "street"],
    ["bbox", GERMANY],
  ]).toString();
  return url.href;
}

/** The German houses and streets in an answer of Photon, best first by its own judgement. */
export function parsePhoton(body: string): Address[] {
  const parsed = answerSchema.safeParse(parseJsonBody(body));
  if (!parsed.success) {
    throw new SourceFormatError("the answer has an unexpected form");
  }
  return parsed.data.features.flatMap(({ geometry, properties }) => {
    const { type, name, housenumber, postcode, city, district, state } =
      properties;
    const street = type === "street" ? name : properties.street;
    if (properties.countrycode !== "DE" || !street || !city) return [];
    if (type !== "street" && !housenumber) return [];
    const [lon, lat] = geometry.coordinates;
    return [
      {
        street,
        houseNumber: type === "street" ? undefined : housenumber,
        postalCode: postcode,
        town: city,
        district,
        state,
        at: { lat, lon },
      },
    ];
  });
}
