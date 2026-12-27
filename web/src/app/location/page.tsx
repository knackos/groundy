import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { RememberOverview } from "@/components/overview-link";
import { PlaceSearch } from "@/components/place-search";
import { Part } from "@/components/section";
import {
  figuresOfTownAt,
  LocationGroup,
  MarketGroups,
  Overview,
  TownOfPoint,
} from "../overview";
import { noiseFigures, surroundingFigures } from "../overview-figures";
import { LocationHeading, ReloadWithoutScript } from "./heading";
import { locationHref, parseLocation } from "./href";

type Props = PageProps<"/location">;

export async function generateMetadata({
  searchParams,
}: Props): Promise<Metadata> {
  const t = await getTranslations();
  const address = parseLocation(await searchParams)?.address;
  return {
    title: `${address ?? t("location.point")} – ${t("app.title")}`,
    robots: { index: false },
  };
}

/** The overview of a point: the market, its town and what is around it. */
export default async function LocationPage({ searchParams }: Props) {
  const params = await searchParams;
  const spot = parseLocation(params);
  if (!spot) notFound();
  const { at, address } = spot;
  const complete = params.complete !== undefined;
  // Asked once for the lines, the group and the overall indication.
  const figures = surroundingFigures(at, address);
  const noise = noiseFigures(at, complete);
  return (
    <main>
      {!complete && <ReloadWithoutScript href={locationHref(at, address)} />}
      <PlaceSearch query={address} />
      <Part complete={complete}>
        <LocationHeading at={at} address={address} />
      </Part>
      <RememberOverview href={locationHref(at, address)} />
      <Overview
        town={figuresOfTownAt(at)}
        location={{ figures, noise }}
        complete={complete}
      >
        <MarketGroups complete={complete} />
        <TownOfPoint at={at} complete={complete} />
        <LocationGroup
          at={at}
          address={address}
          complete={complete}
          figures={figures}
          noise={noise}
        />
      </Overview>
    </main>
  );
}
