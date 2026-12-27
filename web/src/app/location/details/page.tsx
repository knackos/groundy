import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import {
  ClimateTile,
  LoadingTile,
  NoiseTile,
} from "@/components/environment-tiles";
import { FacilityList } from "@/components/facility-list";
import { LocationMap } from "@/components/location-map";
import { PlaceSearch } from "@/components/place-search";
import { Part, Section, Unavailable } from "@/components/section";
import { RADIUS_METRES } from "@/domain/facilities";
import type { LatLon } from "@/domain/geo";
import type { NoiseKind } from "@/domain/noise";
import {
  isAbroad,
  loadClimate,
  loadFacilities,
  loadNoise,
} from "../../load-location";
import { loadTown } from "../../load-town";
import { placeFiguresHref } from "../../places/href";
import { LocationHeading, ReloadWithoutScript } from "../heading";
import { locationDetailsHref, locationHref, parseLocation } from "../href";

type Props = PageProps<"/location/details">;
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
export default async function LocationDetailsPage({ searchParams }: Props) {
  const params = await searchParams;
  const spot = parseLocation(params);
  if (!spot) notFound();
  const complete = params.complete !== undefined;
  const t = await getTranslations();
  return (
    <main>
      {!complete && (
        <ReloadWithoutScript
          href={locationDetailsHref(spot.at, spot.address)}
        />
      )}
      <PlaceSearch query={spot.address} />
      <p>
        <Link href={locationHref(spot.at, spot.address)} prefetch={false}>
          {t("overview.back")}
        </Link>
      </p>
      <Part complete={complete}>
        <LocationHeading {...spot} />
      </Part>
      <Part complete={complete} fallback={null}>
        <TownLink at={spot.at} />
      </Part>
      {complete ? <NoMap /> : <MapSection {...spot} />}
      <div className="location-parts">
        <Section
          title={t("location.around", { metres: RADIUS_METRES })}
          complete={complete}
        >
          <Surroundings {...spot} />
        </Section>
        <Section title={t("location.environment")} complete={complete}>
          <Environment at={spot.at} complete={complete} />
        </Section>
      </div>
    </main>
  );
}

async function TownLink({ at }: { at: LatLon }) {
  const town = await loadTown(at);
  if (!town) return null;
  const t = await getTranslations("location");
  return (
    <p>
      <Link href={placeFiguresHref(town.key)}>
        {t("town", { town: town.name })}
      </Link>
    </p>
  );
}

async function Surroundings({ at, address }: Spot) {
  const facilities = await loadFacilities(at, address);
  if (facilities === null) return <Abroad />;
  return facilities ? <FacilityList {...facilities} /> : <Unavailable />;
}

const CLIMATE = ["sun", "precipitation", "wind"] as const;
const NOISE = ["rail", "road"] as const;
/** Without JavaScript the whole page waits for the noise maps, which can be very slow. */
const PATIENCE_MS = 8000;

async function Environment({
  at,
  complete,
}: {
  at: LatLon;
  complete: boolean;
}) {
  if (await isAbroad(at)) return <Abroad />;
  return (
    <ul className="tile-grid">
      <Part
        complete={complete}
        fallback={CLIMATE.map((kind) => (
          <LoadingTile key={kind} kind={kind} />
        ))}
      >
        <ClimateTiles at={at} />
      </Part>
      {NOISE.map((kind) => (
        <Part
          key={kind}
          complete={complete}
          fallback={<LoadingTile kind={kind} />}
        >
          <NoiseAt
            at={at}
            kind={kind}
            withinMs={complete ? PATIENCE_MS : undefined}
          />
        </Part>
      ))}
    </ul>
  );
}

async function ClimateTiles({ at }: { at: LatLon }) {
  const climate = await loadClimate(at);
  return CLIMATE.map((kind) => (
    <ClimateTile key={kind} kind={kind} climate={climate[kind]} />
  ));
}

async function NoiseAt({
  at,
  kind,
  withinMs,
}: {
  at: LatLon;
  kind: NoiseKind;
  withinMs?: number;
}) {
  return <NoiseTile kind={kind} noise={await loadNoise(at, kind, withinMs)} />;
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
