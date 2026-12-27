import { useTranslations } from "next-intl";
import { RememberOverview } from "@/components/overview-link";
import { PlaceSearch } from "@/components/place-search";
import { EmptyGroup, MarketGroups, Overview } from "./overview";

export default function Home() {
  const t = useTranslations("overview");
  return (
    <main>
      <PlaceSearch />
      <h1>{t("title")}</h1>
      <RememberOverview href="/" />
      <Overview>
        <MarketGroups />
        <EmptyGroup kind="town" />
        <EmptyGroup kind="location" />
      </Overview>
    </main>
  );
}
