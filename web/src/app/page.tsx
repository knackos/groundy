import Link from "next/link";
import { useTranslations } from "next-intl";
import { PlaceSearch } from "@/components/place-search";

export default function Home() {
  const t = useTranslations("overview");
  return (
    <main>
      <PlaceSearch />
      <h1>{t("title")}</h1>
      <p>
        <Link href="/market">{t("details.market")}</Link>
      </p>
    </main>
  );
}
