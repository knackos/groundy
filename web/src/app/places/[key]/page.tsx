import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { RememberOverview } from "@/components/overview-link";
import { placeLevels } from "@/components/place-levels";
import { PlaceSearch } from "@/components/place-search";
import { Unavailable } from "@/components/section";
import { loadPlace } from "../../load-place";
import { EmptyGroup, MarketGroups, Overview, TownGroup } from "../../overview";
import { townFigures } from "../../overview-figures";
import { placeHref } from "../href";

type Props = PageProps<"/places/[key]">;

async function placeOf({ params }: Props) {
  const place = await loadPlace((await params).key);
  return place === null ? notFound() : place;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const place = await placeOf(props);
  const app = (await getTranslations("app"))("title");
  return { title: place ? `${place.municipality.name} – ${app}` : app };
}

export default async function PlacePage(props: Props) {
  const place = await placeOf(props);
  return (
    <main>
      <PlaceSearch />
      {place ? (
        <>
          <h1>{place.municipality.name}</h1>
          <RememberOverview href={placeHref(place.municipality.key)} />
          <Overview town={townFigures(placeLevels(place))}>
            <MarketGroups />
            <TownGroup place={place} />
            <EmptyGroup kind="location" />
          </Overview>
        </>
      ) : (
        <Unavailable />
      )}
    </main>
  );
}
