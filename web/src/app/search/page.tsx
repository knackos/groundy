import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { useId, type ReactNode } from "react";
import { PlaceSearch } from "@/components/place-search";
import { Section, Unavailable } from "@/components/section";
import { addressLabel, type AddressHit } from "@/domain/address-query";
import type { PlaceHits } from "@/read";
import { locationHref } from "../location/href";
import { find, onlyHit, type Found } from "./find";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return {
    title: `${t("search.title")} – ${t("app.title")}`,
    robots: { index: false },
  };
}

export default async function SearchPage({
  searchParams,
}: PageProps<"/search">) {
  const { q } = await searchParams;
  const query = ([q].flat()[0] ?? "").trim();
  const found = query === "" ? undefined : await find(query);
  const only = found && onlyHit(query, found);
  if (only) {
    redirect(
      "placeKey" in only
        ? `/places/${only.placeKey}`
        : locationHref(only.address.at, addressLabel(only.address)),
    );
  }
  const t = await getTranslations("search");
  return (
    <main>
      <Section title={t("title")} main>
        <PlaceSearch query={query} />
        {found && <Results {...found} />}
      </Section>
    </main>
  );
}

function Results({ places, addresses }: Found) {
  const t = useTranslations("search");
  const matching = addresses?.filter((hit) => hit.matches) ?? [];
  const similar = addresses?.filter((hit) => !hit.matches) ?? [];
  const nothing =
    places?.hits.length === 0 && addresses !== null && !addresses?.length;
  return (
    <>
      {nothing && <p>{t("none")}</p>}
      {places === null && <Unavailable />}
      {places && places.hits.length > 0 && <Places {...places} />}
      {addresses === null && <p>{t("addressesUnavailable")}</p>}
      {matching.length > 0 && (
        <Addresses title={t("addresses")} hits={matching} />
      )}
      {similar.length > 0 && <Addresses title={t("similar")} hits={similar} />}
      {matching.length + similar.length > 0 && (
        <p className="source-note">
          {t("addressSource")}{" "}
          <a href="https://www.openstreetmap.org/copyright" rel="noreferrer">
            {t("licence")}
          </a>
        </p>
      )}
    </>
  );
}

function Places({ hits, more }: PlaceHits) {
  const t = useTranslations("search");
  return (
    <>
      <HitList title={t("places")}>
        {hits.map(({ key, name, district, state }) => (
          <li key={key}>
            <Link href={`/places/${key}`} prefetch={false}>
              {name}
            </Link>{" "}
            {district === name ? state : `${district}, ${state}`}
          </li>
        ))}
      </HitList>
      {more && <p>{t("more")}</p>}
      <p className="source-note">
        {t("source")}{" "}
        <a href="https://www.openplzapi.org/" rel="noreferrer">
          OpenPLZ
        </a>
        {", "}
        <a href="https://www.openstreetmap.org/copyright" rel="noreferrer">
          {t("licence")}
        </a>
      </p>
    </>
  );
}

function Addresses({ title, hits }: { title: string; hits: AddressHit[] }) {
  return (
    <HitList title={title}>
      {hits.map((hit) => {
        const label = addressLabel(hit);
        const href = locationHref(hit.at, label);
        const { town, district, state } = hit;
        return (
          <li key={href}>
            <Link href={href} prefetch={false}>
              {label}
            </Link>{" "}
            {[district === town ? undefined : district, state]
              .filter(Boolean)
              .join(", ")}
          </li>
        );
      })}
    </HitList>
  );
}

function HitList({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <>
      <h2 id={id} className="hit-group">
        {title}
      </h2>
      <ul aria-labelledby={id} className="place-hits">
        {children}
      </ul>
    </>
  );
}
