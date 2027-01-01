import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Noise, NoiseKind, NoiseLevel } from "@/domain/noise";
import type { Climate, ClimateValue } from "@/read";
import { indicateClimate, indicateNoise } from "./indications";
import { Loading, Unavailable } from "./section";

export type ClimateKind = keyof Climate;

const DIGITS: Record<ClimateKind, number> = {
  sun: 0,
  precipitation: 0,
  wind: 1,
};
const CC_BY = "https://creativecommons.org/licenses/by/4.0/";
const LICENCES: Record<ClimateKind, string> = {
  sun: CC_BY,
  precipitation: CC_BY,
  wind: "https://www.gesetze-im-internet.de/geonutzv/",
};

function Tile({
  kind,
  children,
}: {
  kind: ClimateKind | NoiseKind;
  children: ReactNode;
}) {
  const t = useTranslations("environment.names");
  return (
    <li className="tile">
      <h3>{t(kind)}</h3>
      {children}
    </li>
  );
}

export function LoadingTile({ kind }: { kind: ClimateKind | NoiseKind }) {
  return (
    <Tile kind={kind}>
      <Loading />
    </Tile>
  );
}

/** The long-term mean at the point, next to the one of Germany, and what it means for a buyer. */
export function ClimateTile({
  kind,
  climate,
}: {
  kind: ClimateKind;
  climate: ClimateValue | undefined;
}) {
  return (
    <Tile kind={kind}>
      {climate ? (
        <ClimateText kind={kind} climate={climate} />
      ) : (
        <Unavailable />
      )}
    </Tile>
  );
}

function ClimateText({
  kind,
  climate,
}: {
  kind: ClimateKind;
  climate: ClimateValue;
}) {
  const t = useTranslations("environment");
  const reasons = useTranslations("overview.reasons");
  const { value, average, from, to, metresAway } = climate;
  const number = useClimateNumber(kind);
  // As text: a year is written without a separator.
  const years = { from: `${from}`, to: `${to}` };
  return (
    <>
      {value === null ? (
        <p>{t("noValue")}</p>
      ) : (
        <p className="latest-value">
          <ClimateAmount kind={kind} value={value} />
        </p>
      )}
      <p>{t(`averages.${kind}`, { value: number(average) })}</p>
      {value !== null && (
        <p>{reasons(indicateClimate(kind, climate).reason)}</p>
      )}
      {metresAway !== undefined && (
        <p>{t("neighbour", { metres: metresAway })}</p>
      )}
      <p className="source-note">
        {t("mean", years)} {kind === "wind" && t("windResolution")}
      </p>
      <p className="source-note">
        {t.rich(`sources.${kind}`, {
          dwd: (text) => (
            <a href="https://www.dwd.de/" rel="noreferrer">
              {text}
            </a>
          ),
          licence: (text) => (
            <a href={LICENCES[kind]} rel="noreferrer">
              {text}
            </a>
          ),
        })}
      </p>
    </>
  );
}

export function useClimateNumber(kind: ClimateKind) {
  const format = useFormatter();
  const digits = DIGITS[kind];
  return (amount: number) =>
    format.number(amount, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
}

/** A value with its unit. */
export function ClimateAmount({
  kind,
  value,
}: {
  kind: ClimateKind;
  value: number;
}) {
  const number = useClimateNumber(kind);
  return useTranslations("environment").rich(`values.${kind}`, {
    value: number(value),
    strong: (text) => <strong>{text}</strong>,
  });
}

/** The official levels of day and night. A gap in the map must not look like silence. */
export function NoiseTile({ kind, noise }: { kind: NoiseKind; noise: Noise }) {
  const t = useTranslations("environment");
  const reasons = useTranslations("overview.reasons");
  const { mark, reason } = indicateNoise(noise);
  return (
    <Tile kind={kind}>
      <p>
        {t("day")} <Level level={noise.day} />
      </p>
      <p>
        {t("night")} <Level level={noise.night} />
      </p>
      {mark && <p>{reasons(reason)}</p>}
      {(noise.day === "unmapped" || noise.night === "unmapped") && (
        <p>{t(`unmappedNote.${kind}`)}</p>
      )}
      <p className="source-note">{t("noiseDate")}</p>
      <p className="source-note">
        {t.rich("noiseSource", {
          uba: (text) => (
            <a
              href="https://www.umweltbundesamt.de/themen/laerm/umgebungslaermrichtlinie/laermkarten"
              rel="noreferrer"
            >
              {text}
            </a>
          ),
        })}
      </p>
    </Tile>
  );
}

export function Level({ level }: { level: NoiseLevel }) {
  const t = useTranslations("environment.levels");
  if (typeof level === "string") return t(level);
  const { from, to, withinMetres } = level;
  return (
    <>
      <strong>
        {to === null ? t("open", { from }) : t("band", { from, to })}
      </strong>
      {withinMetres !== undefined && (
        <> {t("nearby", { metres: withinMetres })}</>
      )}
    </>
  );
}
