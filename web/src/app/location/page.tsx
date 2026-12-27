import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PlaceSearch } from "@/components/place-search";
import { Part } from "@/components/section";
import { LocationHeading, ReloadWithoutScript } from "./heading";
import { locationDetailsHref, locationHref, parseLocation } from "./href";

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

export default async function LocationPage({ searchParams }: Props) {
  const params = await searchParams;
  const spot = parseLocation(params);
  if (!spot) notFound();
  const { at, address } = spot;
  const complete = params.complete !== undefined;
  const t = await getTranslations("overview");
  return (
    <main>
      {!complete && <ReloadWithoutScript href={locationHref(at, address)} />}
      <PlaceSearch query={address} />
      <Part complete={complete}>
        <LocationHeading at={at} address={address} />
      </Part>
      <p>
        <Link href={locationDetailsHref(at, address)} prefetch={false}>
          {t("details.location")}
        </Link>
      </p>
    </main>
  );
}
