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

  return (
    <>
      {routes.map((route) => {
        const isSelected = !hasSelection || selected!.includes(route.code);
        const opacity = dimmed ? 0.12 : isSelected ? 0.9 : 0.14;
        const width = isSelected && hasSelection ? 5 : 3;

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
