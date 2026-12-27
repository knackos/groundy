import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { FacilityList } from "@/components/facility-list";
import { LocationMap } from "@/components/location-map";
import { PlaceSearch } from "@/components/place-search";
import { Part, Section, Unavailable } from "@/components/section";
import { RADIUS_METRES } from "@/domain/facilities";
import type { LatLon } from "@/domain/geo";
import {
  loadFacilities,
  loadTownKey,
  locate,
  type Located,
} from "../load-location";
import { loadPlace } from "../load-place";
import { locationHref, parseLocation } from "./href";

type Props = PageProps<"/location">;
type Spot = { at: LatLon; address?: string };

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

/** A point and what is around it. Its parts load independently, because each can fail. */
export default async function LocationPage({ searchParams }: Props) {
  const params = await searchParams;
  const spot = parseLocation(params);
  if (!spot) notFound();
  const complete = params.complete !== undefined;
  const t = await getTranslations("location");
  return (
    <main>
      {!complete && (
        <noscript>
          <meta
            httpEquiv="refresh"
            content={`0;url=${locationHref(spot.at, spot.address)}&complete`}
          />
        </noscript>
      )}
      <PlaceSearch query={spot.address} />
      <Part complete={complete}>
        <Heading {...spot} />
      </Part>
      <Part complete={complete} fallback={null}>
        <TownLink at={spot.at} />
      </Part>
      {complete ? <NoMap /> : <MapSection {...spot} />}
      <Section
        title={t("around", { metres: RADIUS_METRES })}
        complete={complete}
      >
        <Surroundings {...spot} />
      </Section>
    </main>
  );
}

async function Heading({ at, address }: Spot) {
  const located = await locate(at, address);
  const town = located.heading === null ? await loadTown(at) : null;
  return <HeadingText {...located} town={town?.name} />;
}

function HeadingText({
  heading,
  precision,
  missingNumber,
  town,
}: Located & { town?: string }) {
  const t = useTranslations("location");
  return (
    <>
      <h1>{heading ?? (town ? t("pointIn", { town }) : t("point"))}</h1>
      <p>
        {missingNumber && <>{t("missingNumber", { number: missingNumber })} </>}
        {t(`precision.${precision}`)}
      </p>
    </>
  );
}

async function TownLink({ at }: { at: LatLon }) {
  const town = await loadTown(at);
  if (!town) return null;
  const t = await getTranslations("location");
  return (
    <p>
      <Link href={`/places/${town.key}`}>{t("town", { town: town.name })}</Link>
    </p>
  );
}

/** `null` if the town is unknown, for whatever reason. */
async function loadTown(at: LatLon) {
  const key = await loadTownKey(at);
  const place = key ? await loadPlace(key) : null;
  if (!place) return null;
  // The register writes "Kiel, Landeshauptstadt".
  const [name = ""] = place.municipality.name.split(", ");
  return { key: place.municipality.key, name };
}

async function Surroundings({ at, address }: Spot) {
  const facilities = await loadFacilities(at, address);
  if (facilities === null) return <Abroad />;
  return facilities ? <FacilityList {...facilities} /> : <Unavailable />;
}

/** The map does not wait for the facilities. They follow as soon as they are known. */
function MapSection({ at, address }: Spot) {
  const t = useTranslations("map");
  return (
    <section aria-label={t("label")}>
      <LocationMap
        key={`${at.lat},${at.lon}`}
        at={at}
        facilities={loadFacilities(at, address).then(
          (facilities) => facilities?.found ?? [],
        )}
      />
      <p className="source-note">
        {t.rich("source", {
          year: `${new Date().getFullYear()}`,
          agency: (text) => (
            <a href="https://www.bkg.bund.de" rel="noreferrer">
              {text}
            </a>
          ),
          licence: (text) => (
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              rel="noreferrer"
            >
              {text}
            </a>
          ),
        })}
        {". "}
        {t("privacy")}
      </p>
    </section>
  );
}

/** Without JavaScript there is no map. */
function NoMap() {
  return <p>{useTranslations("map")("unavailable")}</p>;
}

function Abroad() {
  return <p>{useTranslations("location")("abroad")}</p>;
}
