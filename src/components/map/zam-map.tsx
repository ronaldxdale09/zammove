"use client";

/**
 * The map surface every ZamMove screen shares.
 *
 * Wraps mapcn's MapLibre component with the basemap (Google's roadmap, or
 * OpenStreetMap when Google is unavailable), Zamboanga's
 * framing, and the small set of behaviours the app relies on: theme following,
 * bounds fitting, and click-to-pin.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Map, MapControls, useMap, type MapProps } from "@/components/ui/map";
import type { LngLatBounds } from "maplibre-gl";
import { BASEMAP_TINT, DECLUTTER, mapStyles, ZAMBOANGA } from "@/lib/map-style";
import {
  googleConfigured,
  googleFailedThisVisit,
  googleStyle,
  markGoogleFailed,
  openSession,
  type BasemapTheme,
} from "@/lib/google-basemap";
import { boundsOf, type LngLat } from "@/lib/geo";
import { cn } from "@/lib/utils";

type ZamMapProps = Omit<MapProps, "styles"> & {
  /** Hide the zoom controls on screens where a sheet covers them. */
  controls?: boolean;
  /** Rendered alongside the zoom controls, e.g. the locate button. */
  extraControls?: React.ReactNode;
};

export function ZamMap({
  children,
  className,
  controls = true,
  extraControls,
  ...props
}: ZamMapProps) {
  const { resolvedTheme } = useTheme();
  const theme: BasemapTheme = resolvedTheme === "dark" ? "dark" : "light";
  const basemap = useBasemap();

  // Hold the map back for the moment it takes to decide on Google or
  // OpenStreetMap, so it never paints one basemap and then swaps to the other.
  if (!basemap.ready) {
    return (
      <div
        aria-hidden
        className={cn("h-full w-full bg-[#f7f7f5] dark:bg-[#1c2023]", className)}
      />
    );
  }

  return (
    <Map
      styles={basemap.styles}
      theme={theme}
      center={ZAMBOANGA.center}
      zoom={ZAMBOANGA.zoom}
      minZoom={9}
      maxZoom={18}
      maxBounds={ZAMBOANGA.bounds}
      attributionControl={{
        compact: true,
        customAttribution: "Routes mapped by the ZamMove community",
      }}
      className={cn("h-full w-full", className)}
      {...props}
    >
      <BasemapPolish theme={theme} />
      {basemap.provider === "google" && (
        <>
          <GoogleWatchdog onFail={basemap.fallBack} />
          {/* Google's tiles must carry Google's logo: colour on the light map, white on the dark. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size attribution mark */}
          <img
            src={theme === "dark" ? "/brand/google-logo.png" : "/brand/google-logo-color.png"}
            alt="Google"
            className="pointer-events-none absolute top-2.5 left-2.5 z-10 h-[1.1rem] w-auto select-none md:top-auto md:right-9 md:bottom-[0.4rem] md:left-auto"
          />
        </>
      )}
      {controls && (
        <>
          <MapControls
            position="bottom-right"
            showZoom
            // Bottom-right belongs to the sheet and the nav on a phone.
            className="top-2 right-2 bottom-auto md:top-auto md:bottom-10"
          />
          {/* Aligned cleanly above the zoom group on desktop and below it on phones. */}
          {extraControls && (
            <div className="absolute top-[5.25rem] right-2 z-10 flex flex-col gap-1.5 md:top-auto md:bottom-[6.875rem]">
              {extraControls}
            </div>
          )}
        </>
      )}
      {children}
    </Map>
  );
}

/* --------------------------------------------------------------- basemap -- */

type Sessions = Partial<Record<BasemapTheme, string>>;

/**
 * Google's roadmap when it can be had, OpenStreetMap when it can't.
 *
 * A session cached on this device decides it instantly; otherwise the map
 * waits up to three seconds for Google to open one before settling on
 * OpenStreetMap.
 */
function useBasemap() {
  const [state, setState] = useState<{ provider: "google" | "osm" | null; sessions: Sessions }>(
    { provider: null, sessions: {} },
  );

  useEffect(() => {
    let live = true;
    void decideBasemap().then((next) => {
      if (live) setState(next);
    });
    return () => {
      live = false;
    };
  }, []);

  const fallBack = useCallback(() => {
    markGoogleFailed();
    setState({ provider: "osm", sessions: {} });
  }, []);

  const styles = useMemo(() => {
    const { light, dark } = state.sessions;
    if (state.provider !== "google" || !light || !dark) return mapStyles;
    return { light: googleStyle(light, "light"), dark: googleStyle(dark, "dark") };
  }, [state]);

  return { ready: state.provider !== null, provider: state.provider, styles, fallBack };
}

async function decideBasemap(): Promise<{ provider: "google" | "osm"; sessions: Sessions }> {
  if (!googleConfigured || googleFailedThisVisit()) return { provider: "osm", sessions: {} };
  const [light, dark] = await Promise.all([openSession("light"), openSession("dark")]);
  return light && dark
    ? { provider: "google", sessions: { light, dark } }
    : { provider: "osm", sessions: {} };
}

/**
 * Falls back to OpenStreetMap when Google's tiles keep failing — a revoked or
 * over-quota key, or a network that blocks Google — rather than leaving the
 * commuter with a blank grey map under the routes.
 */
function GoogleWatchdog({ onFail }: { onFail: () => void }) {
  const { map } = useMap();

  useEffect(() => {
    if (!map) return;
    let failures = 0;
    const isAbort = (reason: unknown) =>
      (reason as { name?: string } | null)?.name === "AbortError";

    const onError = (event: object) => {
      const { sourceId, error } = event as { sourceId?: string; error?: unknown };
      // A tile cancelled because the map moved on isn't a failure.
      if (sourceId !== "google" || isAbort(error)) return;
      failures += 1;
      if (failures >= 4) onFail();
    };
    // MapLibre lets those cancellations escape as unhandled rejections; they
    // are expected and harmless, so keep them out of the console.
    const onRejection = (event: PromiseRejectionEvent) => {
      if (isAbort(event.reason)) event.preventDefault();
    };

    map.on("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      map.off("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, [map, onFail]);

  return null;
}

/**
 * Frames the map on a set of coordinates. Used when a trip plan is chosen, so
 * the whole itinerary is visible without the commuter panning around.
 */
export function FitBounds({
  coords,
  padding = 48,
  bottomPadding,
  duration = 700,
  /** Refit whenever this changes, even if the coordinates are equivalent. */
  token,
}: {
  coords: LngLat[];
  padding?: number;
  bottomPadding?: number;
  duration?: number;
  token?: string | number;
}) {
  const { map, isLoaded } = useMap();
  const lastToken = useRef<string | number | undefined>(undefined);

  useEffect(() => {
    if (!map || !isLoaded || coords.length === 0) return;
    if (token !== undefined && token === lastToken.current) return;
    lastToken.current = token;

    const [sw, ne] = boundsOf(coords);
    map.fitBounds([sw, ne], {
      padding: {
        top: padding,
        left: padding,
        right: padding,
        bottom: bottomPadding ?? padding,
      },
      duration,
      maxZoom: 16,
    });
  }, [map, isLoaded, coords, padding, bottomPadding, duration, token]);

  return null;
}

/** Reports map clicks as coordinates. Powers "pin a stop you know about". */
export function MapClickTarget({
  onPick,
  enabled = true,
}: {
  onPick: (coords: { lat: number; lon: number }) => void;
  enabled?: boolean;
}) {
  const { map, isLoaded } = useMap();

  useEffect(() => {
    if (!map || !isLoaded || !enabled) return;

    const handler = (event: { lngLat: { lng: number; lat: number } }) => {
      onPick({ lat: event.lngLat.lat, lon: event.lngLat.lng });
    };
    map.on("click", handler);
    const canvas = map.getCanvas();
    const previousCursor = canvas.style.cursor;
    canvas.style.cursor = "crosshair";

    return () => {
      map.off("click", handler);
      canvas.style.cursor = previousCursor;
    };
  }, [map, isLoaded, enabled, onPick]);

  return null;
}

/** Keeps the map centred on a moving point, e.g. the driver's own vehicle. */
export function FollowPoint({
  point,
  enabled,
  zoom = 15.5,
}: {
  point: LngLat | null;
  enabled: boolean;
  zoom?: number;
}) {
  const { map, isLoaded } = useMap();

  useEffect(() => {
    if (!map || !isLoaded || !enabled || !point) return;
    map.easeTo({ center: point, zoom, duration: 900 });
  }, [map, isLoaded, enabled, point, zoom]);

  return null;
}

/**
 * Strips the basemap back to what this app is about, and tints what remains.
 *
 * Runs on every style load, because switching between the light and dark
 * basemap replaces the whole layer list.
 */
function BasemapPolish({ theme }: { theme: "light" | "dark" }) {
  const { map } = useMap();

  useEffect(() => {
    if (!map) return;
    const tint = BASEMAP_TINT[theme];

    const apply = () => {
      const layers = map.getStyle()?.layers ?? [];
      for (const layer of layers) {
        if (DECLUTTER.some((pattern) => pattern.test(layer.id))) {
          if (map.getLayer(layer.id)) map.removeLayer(layer.id);
          continue;
        }
        // Paint properties differ by layer type, and a style can change under
        // us mid-transition; a failure here must never take the map down.
        try {
          if (/water|sea|ocean/.test(layer.id)) {
            if (layer.type === "fill") {
              map.setPaintProperty(layer.id, "fill-color", tint.water);
            } else if (layer.type === "line") {
              map.setPaintProperty(layer.id, "line-color", tint.waterLine);
            }
          }
        } catch {
          /* layer went away between reading the style and painting it */
        }
      }
    };

    if (map.isStyleLoaded()) apply();
    map.on("styledata", apply);
    return () => {
      map.off("styledata", apply);
    };
  }, [map, theme]);

  return null;
}

/* --------------------------------------------------------------- viewport -- */

export type MapViewportState = {
  zoom: number;
  bounds: LngLatBounds | null;
};

/**
 * The map's current zoom and bounds, as a subscription.
 *
 * Every layer decides how much of itself to draw from this, so it has to be
 * cheap: it listens for the end of a gesture rather than every frame, and only
 * publishes a new snapshot when something actually moved. Reading it through
 * useSyncExternalStore keeps the subscription out of an effect.
 */
export function useMapViewport(): MapViewportState {
  const { map, isLoaded } = useMap();
  const snapshot = useRef<MapViewportState>({ zoom: ZAMBOANGA.zoom, bounds: null });

  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!map) return () => {};
      const publish = () => {
        const zoom = map.getZoom();
        const bounds = map.getBounds();
        const previous = snapshot.current;
        const before = previous.bounds;
        const moved =
          !before ||
          Math.abs(previous.zoom - zoom) > 0.01 ||
          Math.abs(before.getWest() - bounds.getWest()) > 1e-6 ||
          Math.abs(before.getSouth() - bounds.getSouth()) > 1e-6 ||
          Math.abs(before.getEast() - bounds.getEast()) > 1e-6 ||
          Math.abs(before.getNorth() - bounds.getNorth()) > 1e-6;
        if (!moved) return;
        snapshot.current = { zoom, bounds };
        onChange();
      };
      publish();
      map.on("moveend", publish);
      map.on("zoomend", publish);
      return () => {
        map.off("moveend", publish);
        map.off("zoomend", publish);
      };
    },
    [map],
  );

  const getSnapshot = useCallback(() => snapshot.current, []);
  void isLoaded;
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Is this point inside the current view, allowing a margin so a marker does
 *  not pop in exactly at the edge? */
export function inView(
  bounds: LngLatBounds | null,
  lon: number,
  lat: number,
  margin = 0.15,
): boolean {
  if (!bounds) return true;
  const west = bounds.getWest();
  const east = bounds.getEast();
  const south = bounds.getSouth();
  const north = bounds.getNorth();
  const padX = (east - west) * margin;
  const padY = (north - south) * margin;
  return (
    lon >= west - padX && lon <= east + padX && lat >= south - padY && lat <= north + padY
  );
}
