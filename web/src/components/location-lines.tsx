import { useTranslations } from "next-intl";
import { RADIUS_METRES, type Facilities } from "@/domain/facilities";
import type { Noise, NoiseKind } from "@/domain/noise";
import type { ClimateValue } from "@/read";
import {
  ClimateAmount,
  Level,
  useClimateNumber,
  type ClimateKind,
} from "./environment-tiles";
import { Distance, FacilityName } from "./facility-list";
import { IndicationLine, Line } from "./indication-line";
import {
  indicateClimate,
  indicateFacilities,
  indicateNoise,
} from "./indications";

/** What was found around a point, together in one line with one mark, and what was not. */
export function FacilityLines({ found, missing, own }: Facilities) {
  const t = useTranslations();
  const indication = indicateFacilities({ found });
  return (
    <ul className="indications">
      {own.map(({ kind, floors }, index) => (
        <Line
          key={index}
          value={t(`location.own.${kind}`, { floors: floors ?? 0 })}
        />
      ))}
      {indication && (
        <IndicationLine
          name={t("location.around", { metres: RADIUS_METRES })}
          value={found.map((row) => (
            <span key={row.kind} className="facility-entry">
              <FacilityName {...row} /> <Distance metres={row.metres} />
            </span>
          ))}
          note={t("overview.countsOnce")}
          indication={indication}
        />
      )}
      {missing.length > 0 && (
        <Line
          value={t("overview.notFound", {
            kinds: missing
              .map((kind) => t(`location.kinds.${kind}`))
              .join(", "),
          })}
          help={
            <>
              {t("location.around", { metres: RADIUS_METRES })}.{" "}
              {t("location.incomplete")}
            </>
          }
        />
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
