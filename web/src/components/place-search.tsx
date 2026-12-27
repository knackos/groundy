import { useTranslations } from "next-intl";

/** A plain form, so that it works without JavaScript and results have an address. */
export function PlaceSearch({ query }: { query?: string }) {
  const t = useTranslations("search");
  return (
    <form className="place-search" role="search" action="/search">
      <label>
        {t("label")}
        <input type="search" name="q" defaultValue={query} required />
      </label>
      <button type="submit">{t("submit")}</button>
    </form>
  );
}
