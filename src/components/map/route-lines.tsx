"use client";

/**
 * Route alignments on the map.
 *
 * Every route is drawn twice: a dark casing underneath so coloured lines stay
 * legible where they overlap on shared corridors, then the route's own band
 * colour on top. Selecting a route dims every other one rather than hiding it,
 * so a commuter keeps their bearings.
 */
import { MapRoute } from "@/components/ui/map";
import { useMapViewport } from "./zam-map";
import type { LngLat } from "@/lib/geo";

export type RouteLine = {
  code: string;
  name: string;
  color: string;
  /** Jeepney, modern PUJ or bus — buses are the provincial long-hauls. */
  vehicleType: string;
  geometry: LngLat[];
};

export function RouteLines({
  routes,
  selected,
  onSelect,
  dimmed = false,
}: {
  routes: RouteLine[];
  /** Route codes to highlight. Empty means "all equally". */
  selected?: string[];
  onSelect?: (code: string) => void;
  /** Push every route into the background, e.g. behind a chosen itinerary. */
  dimmed?: boolean;
}) {
  const hasSelection = !!selected?.length;
  const { zoom } = useMapViewport();

  // Twenty corridors at city zoom is a thicket. Drawn fine and pale they read
  // as the shape of the network; they gain weight as you move in and start
  // needing to follow one.
  const far = zoom < 13;

  return (
    <>
      {routes.map((route) => {
        const isSelected = !hasSelection || selected!.includes(route.code);
        const base = far ? 0.72 : 0.92;
        const opacity = dimmed ? 0.1 : isSelected ? base : 0.12;
        const width = isSelected && hasSelection ? 5 : far ? 2.2 : 3;

        return (
          <MapRoute
            key={route.code}
            id={`route-${route.code}`}
            coordinates={route.geometry}
            color={route.color}
            width={width}
            opacity={opacity}
            interactive={!!onSelect && isSelected}
            onClick={onSelect ? () => onSelect(route.code) : undefined}
          />
        );
      })}
    </>
  );
}

/** A single highlighted alignment — one leg of a chosen itinerary. */
export function ItineraryLine({
  id,
  coordinates,
  color,
  walking = false,
}: {
  id: string;
  coordinates: LngLat[];
  color: string;
  walking?: boolean;
}) {
  if (coordinates.length < 2) return null;
  return (
    <>
      {!walking && (
        <MapRoute
          id={`${id}-casing`}
          coordinates={coordinates}
          color="#04191f"
          width={11}
          opacity={0.35}
          interactive={false}
        />
      )}
      <MapRoute
        id={id}
        coordinates={coordinates}
        color={color}
        width={walking ? 4 : 7}
        opacity={walking ? 0.85 : 1}
        dashArray={walking ? [0.6, 1.6] : undefined}
        interactive={false}
      />
    </>
  );
}
