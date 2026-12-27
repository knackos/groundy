import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Fragment, type ReactNode } from "react";
import { LoadingLine, SeriesLine } from "@/components/indication-line";
import type { Overviewed } from "@/components/indications";
import { OverviewGroup } from "@/components/overview-group";
import { placeLevels, type PlaceLevel } from "@/components/place-levels";
import { Part } from "@/components/section";
import type { Place, SeriesView } from "@/read";
import type { RegionalIndicator } from "@/sources/catalogue";
import { loadPlaceRows, PLACE_INDICATORS } from "./load-place-rows";
import { loadSeries } from "./load-series";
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

/** The groups of an overview side by side, and what their marks are worth. */
export function Overview({ children }: { children: ReactNode }) {
  const t = useTranslations("overview");
  return (
    <>
      <div className="overview">{children}</div>
      <p className="source-note">{t("disclaimer")}</p>
    </>
  );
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
    <SeriesLine name={t(indicator)} series={await loadSeries(indicator)} />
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
      series={row?.series ?? null}
      level={row?.level === levels[0] ? undefined : row?.level}
    />
  );
}

/** The most local level that has a value. */
async function closest(indicator: RegionalIndicator, levels: PlaceLevel[]) {
  const rows = await loadPlaceRows(indicator, levels);
  return rows.find((row) => row.series);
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
