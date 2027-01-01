import { useFormatter, useTranslations } from "next-intl";
import type { Facilities, FacilityRow } from "@/domain/facilities";

/** Everything the map shows, as text. The numbers are the same as on the map. */
export function FacilityList({ found, missing, own }: Facilities) {
  const t = useTranslations("location");
  const reasons = useTranslations("overview.reasons");
  return (
    <>
      {own.map(({ kind, floors }, index) => (
        <p key={index}>{t(`own.${kind}`, { floors: floors ?? 0 })}</p>
      ))}
      <ul className="facilities">
        {found.map((row, index) => (
          <li key={row.kind}>
            <span className="facility-number">{index + 1}</span>{" "}
            <FacilityName {...row} /> <Distance metres={row.metres} />
          </li>
        ))}
        {missing.map((kind) => (
          <li key={kind} className="facility-missing">
            <span className="facility-number">–</span>{" "}
            <span>{t(`kinds.${kind}`)}</span> <span>{t("notFound")}</span>
          </li>
        ))}
      </ul>
      {found.length > 0 && <p>{reasons("facility")}</p>}
      <p className="source-note">
        {t("source")}{" "}
        <a href="https://www.openstreetmap.org/copyright" rel="noreferrer">
          {t("licence")}
        </a>
        {". "}
        {t("incomplete")}
      </p>
    </>
  );
}

export function FacilityName({ kind, name, floors, count }: FacilityRow) {
  const t = useTranslations("location");
  const isRoad = kind === "motorway" || kind === "main_road";
  return (
    <span>
      {t(`kinds.${kind}`)}
      {isRoad && name && ` ${name}`}
      {floors !== undefined && ` ${t("floors", { floors })}`}
      {count !== null && count > 1 && ` · ${t("count", { count })}`}
    </span>
  );
}

export function Distance({ metres }: { metres: number }) {
  const t = useTranslations("location");
  const format = useFormatter();
  return (
    <span className="facility-distance">
      {metres < 10
        ? t("veryClose")
        : t("metres", { metres: format.number(metres) })}
    </span>
  );
}
