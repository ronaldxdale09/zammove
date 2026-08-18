"use client";

/**
 * The map surface every ZamMove screen shares.
 *
 * Wraps mapcn's MapLibre component with the OpenStreetMap basemap, Zamboanga's
 * framing, and the small set of behaviours the app relies on: theme following,
 * bounds fitting, and click-to-pin.
 */
import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { Map, MapControls, useMap, type MapProps } from "@/components/ui/map";
import { mapStyles, ZAMBOANGA } from "@/lib/map-style";
import { boundsOf, type LngLat } from "@/lib/geo";
import { cn } from "@/lib/utils";

type ZamMapProps = Omit<MapProps, "styles"> & {
  /** Hide the zoom/locate controls on screens where a sheet covers them. */
  controls?: boolean;
  onLocate?: (coords: { longitude: number; latitude: number }) => void;
};

export function ZamMap({
  children,
  className,
  controls = true,
  onLocate,
  ...props
}: ZamMapProps) {
  const { resolvedTheme } = useTheme();

  return (
    <Map
      styles={mapStyles}
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      center={ZAMBOANGA.center}
      zoom={ZAMBOANGA.zoom}
      minZoom={9}
      maxZoom={18}
      maxBounds={ZAMBOANGA.bounds}
      attributionControl={{ compact: true }}
      className={cn("h-full w-full", className)}
      {...props}
    >
      {controls && (
        <MapControls
          position="bottom-right"
          showZoom
          showLocate
          onLocate={onLocate}
          // Bottom-right belongs to the sheet and the nav on a phone.
          className="top-2 right-2 bottom-auto md:top-auto md:bottom-10"
        />
      )}
      {children}
    </Map>
  );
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
