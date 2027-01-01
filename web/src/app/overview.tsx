import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import type { ClimateKind } from "@/components/environment-tiles";
import { IndicationLine, LoadingLine } from "@/components/indication-line";
import type { Overviewed } from "@/components/indications";
import {
  ClimateLine,
  FacilityLines,
  NoiseLine,
} from "@/components/location-lines";
import { lineSeries } from "@/components/line-series";
import { LoadingGroup, OverviewGroup } from "@/components/overview-group";
import { placeLevels, type PlaceLevel } from "@/components/place-levels";
import { RangeControl } from "@/components/range-control";
import type { Figure } from "@/components/results";
import { Part, Unavailable } from "@/components/section";
import { SeriesLine } from "@/components/series-line";
import {
  GroupVerdict,
  OverallSection,
  OverallVerdict,
} from "@/components/verdicts";
import { RADIUS_METRES } from "@/domain/facilities";
import type { LatLon } from "@/domain/geo";
import type { NoiseKind } from "@/domain/noise";
import type { Place } from "@/read";
import type { RegionalIndicator } from "@/sources/catalogue";
import {
  isAbroad,
  loadClimate,
  loadFacilities,
  loadTownKey,
} from "./load-location";
import { PLACE_INDICATORS } from "./load-place-rows";
import { loadSeries } from "./load-series";
import { loadTown } from "./load-town";
import { locationDetailsHref } from "./location/href";
import {
  CLIMATE,
  closest,
  marketFigures,
  NOISE,
  noiseAt,
  townFigures,
} from "./overview-figures";
import { placeFiguresHref } from "./places/href";

const MARKET = {
  buy: {
    href: "/market",
    indicators: [
      "affordability_index",
      "mortgage_rate",
      "house_price_index",
      "inflation",
    ],
  },
  economy: {
    href: "/market#figures",
    indicators: ["gdp_growth", "unemployment_rate", "company_insolvencies"],
  },
} satisfies Record<string, { href: string; indicators: Overviewed[] }>;

/** The choice of the time frame, the overall indication and the groups, which are closed at first. */
export function Overview({
  town = null,
  location = null,
  townGroup = <EmptyGroup kind="town" />,
  locationGroup = <EmptyGroup kind="location" />,
  complete = false,
}: {
  /** Figures of the groups that need an input; `null` without one. */
  town?: Promise<Figure[]> | null;
  location?: { figures: Promise<Figure[]>; noise: Promise<Figure[]> } | null;
  townGroup?: ReactNode;
  locationGroup?: ReactNode;
  complete?: boolean;
}) {
  const t = useTranslations("overview");
  return (
    <>
      {/* Without JavaScript nothing could be chosen. */}
      {!complete && <RangeControl legend={t("range")} />}
      <OverallSection>
        <Part complete={complete}>
          <Overall town={town} location={location} complete={complete} />
        </Part>
      </OverallSection>
      {/* The same order as in `Overall`. */}
      <div className="overview">
        <MarketGroup group="buy" complete={complete} />
        {locationGroup}
        {townGroup}
        <MarketGroup group="economy" complete={complete} />
      </div>
    </>
  );
}

async function Overall({
  town,
  location,
  complete,
}: {
  town: Promise<Figure[]> | null;
  location: { figures: Promise<Figure[]>; noise: Promise<Figure[]> } | null;
  complete: boolean;
}) {
  const t = await getTranslations("overview.groups");
  const [buy, economy, ofTown, ofLocation, noise] = await Promise.all([
    marketFigures(MARKET.buy.indicators),
    marketFigures(MARKET.economy.indicators),
    town,
    location?.figures ?? null,
    complete ? location?.noise : undefined,
  ]);
  return (
    <OverallVerdict
      groups={[
        { group: "buy", title: t("buyShort"), figures: buy },
        {
          group: "location",
          title: t("location"),
          figures: ofLocation && [...ofLocation, ...(noise ?? [])],
          takesLater: true,
        },
        { group: "town", title: t("town"), figures: ofTown },
        { group: "economy", title: t("economyShort"), figures: economy },
      ]}
      later={complete ? undefined : location?.noise}
    />
  );
}

async function Verdict({
  figures,
  noise,
  complete,
}: {
  figures: Promise<Figure[]>;
  noise?: Promise<Figure[]>;
  complete: boolean;
}) {
  const known = await figures;
  if (!noise) return <GroupVerdict figures={known} />;
  return complete ? (
    <GroupVerdict figures={[...known, ...(await noise)]} />
  ) : (
    <GroupVerdict figures={known} later={noise} />
  );
}

/** What is known about the town of a point. Empty if there is none or it cannot be read. */
export async function figuresOfTownAt(at: LatLon): Promise<Figure[]> {
  const town = await loadTown(at);
  return town ? townFigures(placeLevels(town.place)) : [];
}

/** When to buy or how the economy is doing, for Germany. */
function MarketGroup({
  group,
  complete,
}: {
  group: keyof typeof MARKET;
  complete: boolean;
}) {
  const t = useTranslations();
  const { href, indicators } = MARKET[group];
  return (
    <OverviewGroup
      title={t(`overview.groups.${group}`)}
      verdict={
        <Part complete={complete}>
          <Verdict figures={marketFigures(indicators)} complete={complete} />
        </Part>
      }
      details={{ href, label: t(`overview.details.${group}`) }}
    >
      <ul className="indications">
        {indicators.map((indicator) => (
          <Part
            key={indicator}
            complete={complete}
            fallback={<LoadingLine name={t(`indicators.${indicator}`)} />}
          >
            <MarketLine indicator={indicator} />
          </Part>
        ))}
      </ul>
    </OverviewGroup>
  );
}

async function MarketLine({ indicator }: { indicator: Overviewed }) {
  const t = await getTranslations("indicators");
  const series = await loadSeries(indicator);
  return (
    <SeriesLine name={t(indicator)} series={series && lineSeries(series)} />
  );
}

/** How a town is doing. */
export function TownGroup({
  place,
  complete = false,
}: {
  place: Place;
  complete?: boolean;
}) {
  const t = useTranslations();
  const { key, name } = place.municipality;
  const levels = placeLevels(place);
  return (
    <OverviewGroup
      title={t("overview.groups.townNamed", { town: name })}
      verdict={
        <Part complete={complete}>
          <Verdict figures={townFigures(levels)} complete={complete} />
        </Part>
      }
      details={{
        href: placeFiguresHref(key),
        label: t("overview.details.town"),
      }}
    >
      <ul className="indications">
        {PLACE_INDICATORS.map((indicator) => (
          <Part
            key={indicator}
            complete={complete}
            fallback={<LoadingLine name={t(`indicators.${indicator}`)} />}
          >
            <TownLine indicator={indicator} levels={levels} />
          </Part>
        ))}
      </ul>
    </OverviewGroup>
  );
}

async function TownLine({
  indicator,
  levels,
}: {
  indicator: RegionalIndicator;
  levels: PlaceLevel[];
}) {
  const t = await getTranslations("indicators");
  const row = await closest(indicator, levels);
  return (
    <SeriesLine
      name={t(indicator)}
      series={row?.series ? lineSeries(row.series) : null}
      level={row?.level === levels[0] ? undefined : row?.level}
    />
  );
}

/** A group that needs an input first. */
function EmptyGroup({ kind }: { kind: "town" | "location" }) {
  const t = useTranslations("overview");
  return (
    <OverviewGroup title={t(`groups.${kind}`)}>
      <p>{t(`empty.${kind}`)}</p>
    </OverviewGroup>
  );
}

type Spot = { at: LatLon; address?: string; complete: boolean };

/** The town a point lies in, or why there is none. */
export function TownOfPoint({ at, complete }: Omit<Spot, "address">) {
  const t = useTranslations("overview.groups");
  return (
    <Part complete={complete} fallback={<LoadingGroup title={t("town")} />}>
      <FoundTown at={at} complete={complete} />
    </Part>
  );
}

async function FoundTown({ at, complete }: Omit<Spot, "address">) {
  const town = await loadTown(at);
  if (town) return <TownGroup place={town.place} complete={complete} />;
  const t = await getTranslations();
  return (
    <OverviewGroup title={t("overview.groups.town")}>
      {town === undefined ? (
        <Unavailable />
      ) : (
        <p>
          {(await loadTownKey(at)) === null
            ? t("location.abroad")
            : t("overview.townUnknown")}
        </p>
      )}
    </OverviewGroup>
  );
}

/** What is around a point. Its lines load independently, because each source can be slow or fail. */
export function LocationGroup({
  at,
  address,
  complete,
  figures,
  noise,
}: Spot & { figures: Promise<Figure[]>; noise: Promise<Figure[]> }) {
  const t = useTranslations();
  const loading = (kind: ClimateKind | NoiseKind) => (
    <LoadingLine key={kind} name={t(`environment.names.${kind}`)} />
  );
  return (
    <OverviewGroup
      title={t("overview.groups.location")}
      verdict={
        <Part complete={complete}>
          <Verdict figures={figures} noise={noise} complete={complete} />
        </Part>
      }
      details={{
        href: locationDetailsHref(at, address),
        label: t("overview.details.location"),
      }}
    >
      <Part
        complete={complete}
        fallback={
          <ul className="indications">
            <LoadingLine
              name={t("location.around", { metres: RADIUS_METRES })}
            />
          </ul>
        }
      >
        <Surroundings at={at} address={address} />
      </Part>
      <ul className="indications">
        <Part complete={complete} fallback={CLIMATE.map(loading)}>
          <ClimateLines at={at} />
        </Part>
        {NOISE.map((kind) => (
          <Part key={kind} complete={complete} fallback={loading(kind)}>
            <NoiseAt at={at} kind={kind} complete={complete} />
          </Part>
        ))}
      </ul>
    </OverviewGroup>
  );
}

async function Surroundings({ at, address }: Omit<Spot, "complete">) {
  const facilities = await loadFacilities(at, address);
  if (facilities) return <FacilityLines {...facilities} />;
  const t = await getTranslations("location");
  if (facilities === null) return <p>{t("abroad")}</p>;
  return (
    <ul className="indications">
      <IndicationLine
        name={t("around", { metres: RADIUS_METRES })}
        indication={{ mark: null, reason: "unavailable" }}
      />
    </ul>
  );
}

/** Does not wait for the slower question whether the point is in Germany, unless there is no value. */
async function ClimateLines({ at }: { at: LatLon }) {
  const climate = await loadClimate(at);
  const empty = CLIMATE.every(
    (kind) => (climate[kind]?.value ?? null) === null,
  );
  if (empty && (await isAbroad(at))) return null;
  return CLIMATE.map((kind) => (
    <ClimateLine key={kind} kind={kind} climate={climate[kind]} />
  ));
}

async function NoiseAt({
  at,
  kind,
  complete,
}: {
  at: LatLon;
  kind: NoiseKind;
  complete: boolean;
}) {
  const noise = await noiseAt(at, kind, complete);
  return noise && <NoiseLine kind={kind} noise={noise} />;
}
