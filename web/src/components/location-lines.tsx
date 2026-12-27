import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { RADIUS_METRES, type Facilities } from "@/domain/facilities";
import type { Noise, NoiseKind } from "@/domain/noise";
import type { ClimateValue } from "@/read";
import {
  ClimateAmount,
  Level,
  LICENCES,
  useClimateNumber,
  type ClimateKind,
} from "./environment-tiles";
import { Distance, FacilityName } from "./facility-list";
import { IndicationLine } from "./indication-line";
import { indicateClimate, indicateNoise } from "./indications";

/** What was found around a point, one line each, and in one line what was not. */
export function FacilityLines({ found, missing, own }: Facilities) {
  const t = useTranslations();
  return (
    <ul className="indications">
      {own.map(({ kind, floors }, index) => (
        <li key={index} className="indication">
          <span className="indication-value">
            {t(`location.own.${kind}`, { floors: floors ?? 0 })}
          </span>
        </li>
      ))}
      {found.map((row) => (
        <IndicationLine
          key={row.kind}
          name={<FacilityName {...row} />}
          value={<Distance metres={row.metres} />}
          indication={{ mark: "unfavourable", reason: "facility" }}
        />
      ))}
      {missing.length > 0 && (
        <li className="indication">
          <span className="indication-value">
            {t("overview.notFound", {
              kinds: missing
                .map((kind) => t(`location.kinds.${kind}`))
                .join(", "),
              metres: RADIUS_METRES,
            })}
          </span>{" "}
          <span className="indication-reason">{t("location.incomplete")}</span>
        </li>
      )}
    </ul>
  );
}

/** The mean of several years next to the one of Germany. */
export function ClimateLine({
  kind,
  climate,
}: {
  kind: ClimateKind;
  climate: ClimateValue | undefined;
}) {
  const t = useTranslations();
  const number = useClimateNumber(kind);
  const notes = climate && [
    t(`environment.averages.${kind}`, { value: number(climate.average) }),
    ...(climate.metresAway === undefined
      ? []
      : [t("overview.neighbour", { metres: climate.metresAway })]),
  ];
  return (
    <IndicationLine
      name={t(`environment.names.${kind}`)}
      value={
        climate &&
        climate.value !== null && (
          <>
            <ClimateAmount kind={kind} value={climate.value} />
            {", "}
            {t("overview.years", {
              from: `${climate.from}`,
              to: `${climate.to}`,
            })}
          </>
        )
      }
      note={notes?.join(" · ")}
      indication={indicateClimate(kind, climate)}
    />
  );
}

export function NoiseLine({ kind, noise }: { kind: NoiseKind; noise: Noise }) {
  const t = useTranslations("environment");
  return (
    <IndicationLine
      name={t(`names.${kind}`)}
      value={
        <>
          {t("day")} <Level level={noise.day} />
          {" · "}
          {t("night")} <Level level={noise.night} />
        </>
      }
      indication={indicateNoise(noise)}
    />
  );
}

/** Everything the lines above come from, as the licences require. */
export function LocationSources() {
  const link = (href: string) =>
    function SourceLink(text: ReactNode) {
      return (
        <a href={href} rel="noreferrer">
          {text}
        </a>
      );
    };
  return (
    <p className="source-note">
      {useTranslations("overview").rich("locationSources", {
        osm: link("https://www.openstreetmap.org/copyright"),
        dwd: link("https://www.dwd.de/"),
        ccby: link(LICENCES.sun),
        geonutzv: link(LICENCES.wind),
        uba: link(
          "https://www.umweltbundesamt.de/themen/laerm/umgebungslaermrichtlinie/laermkarten",
        ),
      })}
    </p>
  );
}
