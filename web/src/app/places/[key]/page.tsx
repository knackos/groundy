import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PlaceSearch } from "@/components/place-search";
import { Unavailable } from "@/components/section";
import { loadPlace } from "../../load-place";
import { placeFiguresHref } from "../href";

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
  const t = await getTranslations("overview");
  return (
    <main>
      <PlaceSearch />
      {place ? (
        <>
          <h1>{place.municipality.name}</h1>
          <p>
            <Link href={placeFiguresHref(place.municipality.key)}>
              {t("details.town")}
            </Link>
          </p>
        </>
      ) : (
        <Unavailable />
      )}
    </main>
  );
}
