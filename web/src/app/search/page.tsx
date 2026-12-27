import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { PlaceSearch } from "@/components/place-search";
import { Section, Unavailable } from "@/components/section";
import { getMarketReader, type PlaceHits } from "@/read";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("search.title")} – ${t("app.title")}` };
}

export default async function SearchPage({
  searchParams,
}: PageProps<"/search">) {
  const { q } = await searchParams;
  const query = ([q].flat()[0] ?? "").trim();
  const found = query === "" ? undefined : await findPlaces(query);
  const [only, ...others] = found?.hits ?? [];
  if (only && others.length === 0) redirect(`/places/${only.key}`);
  const t = await getTranslations("search");
  return (
    <main>
      <Section title={t("title")} main>
        <PlaceSearch query={query} />
        {found && <Hits {...found} />}
        {found === null && <Unavailable />}
      </Section>
    </main>
  );
}

/** `null` if places cannot be read at the moment. */
async function findPlaces(query: string): Promise<PlaceHits | null> {
  try {
    return await getMarketReader().searchPlaces(query);
  } catch (error) {
    console.error("could not search places:", error);
    return null;
  }
}

function Hits({ hits, more }: PlaceHits) {
  const t = useTranslations("search");
  if (hits.length === 0) return <p>{t("none")}</p>;
  return (
    <>
      <ul className="place-hits">
        {hits.map(({ key, name, district, state }) => (
          <li key={key}>
            <Link href={`/places/${key}`} prefetch={false}>
              {name}
            </Link>{" "}
            {district === name ? state : `${district}, ${state}`}
          </li>
        ))}
      </ul>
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
