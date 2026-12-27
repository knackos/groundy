import { useTranslations } from "next-intl";
import type { IndicatorKey } from "@/sources/catalogue";

const NOTED = [
  "inhabitants",
  "gdp_per_capita",
  "company_insolvencies",
] as const;

/** What a reader must know to read the values correctly, if there is anything. */
export function IndicatorNote({ indicator }: { indicator: IndicatorKey }) {
  const t = useTranslations("notes");
  const key = NOTED.find((noted) => noted === indicator);
  return key ? <p>{t(key)}</p> : null;
}
