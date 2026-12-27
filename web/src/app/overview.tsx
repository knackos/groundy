import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Fragment, type ReactNode } from "react";
import type { ClimateKind } from "@/components/environment-tiles";
import { IndicationLine, LoadingLine } from "@/components/indication-line";
import type { Overviewed } from "@/components/indications";
import {
  ClimateLine,
  FacilityLines,
  LocationSources,
  NoiseLine,
} from "@/components/location-lines";
import { OverviewGroup } from "@/components/overview-group";
import { placeLevels, type PlaceLevel } from "@/components/place-levels";
import { RangeControl } from "@/components/range-control";
import type { Figure } from "@/components/results";
import { Loading, Part, Unavailable } from "@/components/section";
import { SeriesLine, type LineSeries } from "@/components/series-line";
import {
  GroupVerdict,
  OverallSection,
  OverallVerdict,
} from "@/components/verdicts";
import { RADIUS_METRES } from "@/domain/facilities";
import type { LatLon } from "@/domain/geo";
import type { NoiseKind } from "@/domain/noise";
import type { Place, SeriesView } from "@/read";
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
      "deposit_rate",
      "pfandbrief_yield",
      "house_price_index",
      "inflation",
    ],
  },
  economy: {
    href: "/market#figures",
    indicators: [
      "gdp_growth",
      "unemployment_rate",
      "company_insolvencies",
      "inhabitants",
      "median_age",
    ],
  },
} satisfies Record<string, { href: string; indicators: Overviewed[] }>;

/** The choice of the time frame, the overall indication and the groups side by side. */
export function Overview({
  town = null,
  location = null,
  complete = false,
  children,
}: {
  /** Figures of the groups that need an input; `null` without one. */
  town?: Promise<Figure[]> | null;
  location?: { figures: Promise<Figure[]>; noise: Promise<Figure[]> } | null;
  complete?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("overview");
  return (
    <>
      {/* Without JavaScript nothing could be chosen. */}
      {!complete && <RangeControl legend={t("range")} note={t("rangeNote")} />}
      <OverallSection>
        <Part complete={complete}>
          <Overall town={town} location={location} complete={complete} />
        </Part>
      </OverallSection>
      <div className="overview">{children}</div>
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
        { title: t("buy"), figures: buy },
        { title: t("economy"), figures: economy },
        { title: t("town"), figures: ofTown },
        {
          title: t("location"),
          figures: ofLocation && [...ofLocation, ...(noise ?? [])],
        },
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

/** When to buy and how the economy is doing, for Germany. */
export function MarketGroups({ complete = false }: { complete?: boolean }) {
  const t = useTranslations();
  return (["buy", "economy"] as const).map((group) => {
    const { href, indicators } = MARKET[group];
    return (
      <OverviewGroup
        key={group}
        title={t(`overview.groups.${group}`)}
        verdict={
          <Part complete={complete}>
            <Verdict figures={marketFigures(indicators)} complete={complete} />
          </Part>
        }
        details={{ href, label: t(`overview.details.${group}`) }}
        sources={
          <Part complete={complete} fallback={null}>
            <Sources series={indicators.map((key) => loadSeries(key))} />
          </Part>
        }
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
  });
}

async function MarketLine({ indicator }: { indicator: Overviewed }) {
  const t = await getTranslations("indicators");
  return (
    <SeriesLine
      name={t(indicator)}
      series={lineSeries(await loadSeries(indicator))}
    />
  );
}

/** The part of a series that is sent to the browser. */
function lineSeries(series: SeriesView | null): LineSeries | null {
  if (!series) return null;
  const { indicator, points, frequency, unit, decimals } = series;
  const { flatThreshold, stale } = series;
  return {
    indicator,
    points,
    frequency,
    unit,
    decimals,
    flatThreshold,
    stale,
  };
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
      sources={
        <Part complete={complete} fallback={null}>
          <Sources
            series={PLACE_INDICATORS.map(
              async (indicator) =>
                (await closest(indicator, levels))?.series ?? null,
            )}
          />
        </Part>
      }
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
      series={lineSeries(row?.series ?? null)}
      level={row?.level === levels[0] ? undefined : row?.level}
    />
  );
}

/** A group that needs an input first. */
export function EmptyGroup({ kind }: { kind: "town" | "location" }) {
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
    <Part
      complete={complete}
      fallback={
        <OverviewGroup title={t("town")}>
          <Loading />
        </OverviewGroup>
      }
    >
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
      sources={<LocationSources />}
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

/** Each source of a group once. */
async function Sources({ series }: { series: Promise<SeriesView | null>[] }) {
  const urls = new Map(
    (await Promise.all(series)).flatMap((one) =>
      one ? [[one.source.attribution, one.source.url] as const] : [],
    ),
  );
  return (
    <p className="source-note">
      {[...urls].map(([attribution, url], index) => (
        <Fragment key={attribution}>
          {index > 0 && " · "}
          <a href={url} rel="noreferrer">
            {attribution}
          </a>
        </Fragment>
      ))}
    </p>
  );
}
