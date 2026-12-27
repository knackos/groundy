"use client";

import type { Map as MapLibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  Suspense,
  use,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { locationDetailsHref, parseLocation } from "@/app/location/href";
import { RADIUS_METRES, type FacilityRow } from "@/domain/facilities";
import type { LatLon } from "@/domain/geo";
import { circle, mapColour, styleUrl } from "./map-style";
import { useDarkMode } from "./use-dark-mode";

type MapLibre = typeof import("maplibre-gl");

/**
 * A new object for every loaded style, because a style removes what was drawn on the one before.
 * There is none while a style is loading: drawing would fail then.
 */
type OpenMap = { library: MapLibre; map: MapLibreMap; dark: boolean };

const CIRCLE = "circle";
const OTHERS = "others";

/**
 * The property with a circle of `RADIUS_METRES`, and the facilities as soon as they are known. The list below
 * says the same as text. Give it a `key`, so that another point starts with a new map.
 */
export function LocationMap({
  at,
  facilities,
}: {
  at: LatLon;
  facilities: Promise<FacilityRow[]>;
}) {
  const t = useTranslations("map");
  const container = useRef<HTMLDivElement>(null);
  const { open, failed, tapped } = useMap(container, at);
  if (failed) return <p>{t("unavailable")}</p>;

  // The map also shows places far outside Germany, for which there is no page.
  const picked =
    tapped && parseLocation({ lat: `${tapped.lat}`, lon: `${tapped.lon}` })?.at;
  return (
    <>
      <div ref={container} className="location-map" />
      {open && (
        <>
          <Circle {...open} at={at} />
          <Marker {...open} at={at} className="map-property" />
          <Suspense>
            <FacilityMarkers open={open} facilities={facilities} />
          </Suspense>
          {picked && <Marker {...open} at={picked} className="map-picked" />}
        </>
      )}
      {picked && (
        <p>
          <Link href={locationDetailsHref(picked)} prefetch={false}>
            {t("show")}
          </Link>
        </p>
      )}
    </>
  );
}

/** Opens a map in the container and follows the choice between light and dark. */
function useMap(container: RefObject<HTMLDivElement | null>, at: LatLon) {
  const t = useTranslations("map");
  const dark = useDarkMode();
  const [open, setOpen] = useState<OpenMap | null>(null);
  const [failed, setFailed] = useState(false);
  const [tapped, setTapped] = useState<LatLon | null>(null);
  const wanted = useRef({ at, dark, t });
  /** Which style was asked for, and whether it has arrived. */
  const style = useRef({ dark, loaded: false });

  useEffect(() => {
    wanted.current = { at, dark, t };
  }, [at, dark, t]);

  useEffect(() => {
    let map: MapLibreMap | undefined;
    let closed = false;

    async function start() {
      const library = await import("maplibre-gl");
      if (closed || !container.current) return;
      library.setWorkerUrl("/map-worker");
      style.current = { dark: wanted.current.dark, loaded: false };
      const opened = createMap(library, container.current, wanted.current);
      map = opened;

      let problems = 0;
      let tiles = 0;
      opened.on("style.load", () => {
        style.current.loaded = true;
        setOpen({ library, map: opened, dark: style.current.dark });
      });
      opened.on("styledataloading", () => {
        setOpen(null);
      });
      opened.on("sourcedata", (event) => {
        if (event.tile && ![CIRCLE, OTHERS].includes(event.sourceId)) tiles++;
      });
      opened.on("error", () => {
        problems++;
        if (!style.current.loaded) setFailed(true);
      });
      // A missing tile leaves a gap. Without any tile there is nothing to see.
      opened.on("idle", () => {
        if (problems > 0 && tiles === 0) setFailed(true);
      });
      opened.on("click", ({ lngLat }) => {
        setTapped({ lat: lngLat.lat, lon: lngLat.lng });
      });
    }

    start().catch(() => {
      if (!closed) setFailed(true);
    });
    return () => {
      closed = true;
      map?.remove();
    };
  }, [container]);

  useEffect(() => {
    if (!open || style.current.dark === dark) return;
    style.current = { dark, loaded: false };
    open.map.setStyle(styleUrl(dark), { diff: false });
  }, [open, dark]);

  return { open, failed, tapped };
}

function createMap(
  library: MapLibre,
  container: HTMLElement,
  {
    at,
    dark,
    t,
  }: {
    at: LatLon;
    dark: boolean;
    t: ReturnType<typeof useTranslations<"map">>;
  },
): MapLibreMap {
  const bounds = new library.LngLatBounds();
  for (const { lat, lon } of circle(at, RADIUS_METRES)) {
    bounds.extend([lon, lat]);
  }
  const map = new library.Map({
    container,
    style: styleUrl(dark),
    bounds,
    fitBoundsOptions: { padding: 12 },
    attributionControl: false, // stands below the map, always visible
    cooperativeGestures: true, // one finger scrolls the page
    dragRotate: false,
    touchPitch: false,
    maxPitch: 0,
    locale: {
      "Map.Title": t("title"),
      "NavigationControl.ZoomIn": t("zoomIn"),
      "NavigationControl.ZoomOut": t("zoomOut"),
      "CooperativeGesturesHandler.MobileHelpText": t("twoFingers"),
      "CooperativeGesturesHandler.WindowsHelpText": t("ctrlScroll"),
      "CooperativeGesturesHandler.MacHelpText": t("cmdScroll"),
    },
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new library.NavigationControl({ showCompass: false }));
  return map;
}

function Circle({ map, dark, at }: OpenMap & { at: LatLon }) {
  useEffect(() => {
    if (map.getSource(CIRCLE)) return;
    const ring = circle(at, RADIUS_METRES).map(({ lat, lon }) => [lon, lat]);
    map.addSource(CIRCLE, {
      type: "geojson",
      data: { type: "Polygon", coordinates: [ring] },
    });
    map.addLayer({
      id: "circle-area",
      type: "fill",
      source: CIRCLE,
      paint: { "fill-color": mapColour(dark), "fill-opacity": 0.08 },
    });
    map.addLayer({
      id: "circle-line",
      type: "line",
      source: CIRCLE,
      paint: { "line-color": mapColour(dark), "line-width": 2 },
    });
  }, [map, dark, at]);
  return null;
}

/** Numbers as in the list for the nearest of each kind, small dots for the others. */
function FacilityMarkers({
  open,
  facilities,
}: {
  open: OpenMap;
  facilities: Promise<FacilityRow[]>;
}) {
  const rows = use(facilities);
  const { map, dark } = open;
  useEffect(() => {
    if (map.getSource(OTHERS)) return;
    const points = rows.flatMap((row) => row.others);
    map.addSource(OTHERS, {
      type: "geojson",
      data: {
        type: "MultiPoint",
        coordinates: points.map(({ lat, lon }) => [lon, lat]),
      },
    });
    map.addLayer({
      id: OTHERS,
      type: "circle",
      source: OTHERS,
      paint: { "circle-color": mapColour(dark), "circle-radius": 4 },
    });
  }, [map, dark, rows]);
  // The nearest is the most important one and lies on top.
  return rows
    .map((row, index) => (
      <Marker
        key={row.kind}
        {...open}
        at={row.at}
        className="map-number"
        text={`${index + 1}`}
      />
    ))
    .toReversed();
}

/** Hidden from screen readers, because the list has the same content. */
function Marker({
  library,
  map,
  at,
  className,
  text = "",
}: OpenMap & { at: LatLon; className: string; text?: string }) {
  useEffect(() => {
    const element = document.createElement("div");
    element.className = className;
    element.textContent = text;
    element.setAttribute("aria-hidden", "true");
    const marker = new library.Marker({ element })
      .setLngLat([at.lon, at.lat])
      .addTo(map);
    return () => {
      marker.remove();
    };
  }, [library, map, at, className, text]);
  return null;
}
