"use client";

/**
 * The one map instance the commuter app keeps alive. Screens describe what it
 * should show through the scene context; this renders that description.
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { ZamMap, FitBounds, MapClickTarget } from "@/components/map/zam-map";
import { RouteLines, ItineraryLine, type RouteLine } from "@/components/map/route-lines";
import { StopMarkers, PointMarker, type StopPin } from "@/components/map/stop-markers";
import { VehicleMarkers, type LiveVehicle } from "@/components/map/vehicle-markers";
import { useMapScene } from "./scene";
import { DETENT } from "./sheet-panel";
import type { LngLat } from "@/lib/geo";

export function SharedMap({
  onSelectVehicle,
  onSelectStop,
}: {
  onSelectVehicle?: (vehicle: LiveVehicle) => void;
  onSelectStop?: (stop: StopPin) => void;
}) {
  const { scene, setScene, focusCoords, focusToken, sheetHeight } = useMapScene();

  // On a phone the sheet covers the bottom of the map, so an itinerary framed
  // against the full viewport would sit half-hidden behind it.
  const [sheetCover, setSheetCover] = useState(0);
  useEffect(() => {
    const measure = () =>
      setSheetCover(
        window.innerWidth < 768 ? Math.round(window.innerHeight * DETENT[sheetHeight]) + 24 : 0,
      );
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [sheetHeight]);

  const geometry = useQuery(api.network.routeGeometry, {});
  const stops = useQuery(api.network.listStops, {});
  const vehicles = useQuery(api.tracking.liveVehicles, {});

  const routeLines: RouteLine[] = useMemo(
    () =>
      (geometry ?? []).map((r) => ({
        code: r.code,
        name: r.name,
        color: r.color,
        geometry: r.geometry as LngLat[],
      })),
    [geometry],
  );

  const geometryByCode = useMemo(() => {
    const out = new Map<string, LngLat[]>();
    for (const route of routeLines) out.set(route.code, route.geometry);
    return out;
  }, [routeLines]);

  return (
    <ZamMap onLocate={undefined}>
      <RouteLines
        routes={routeLines}
        selected={scene.highlightRoutes}
        dimmed={scene.dimRoutes}
      />

      {scene.legs.map((leg) => (
        <ItineraryLine
          key={leg.id}
          id={leg.id}
          coordinates={leg.path}
          color={leg.color}
          walking={leg.walking}
        />
      ))}

      {scene.showStops && (
        <StopMarkers
          stops={stops as StopPin[] | undefined}
          routeFilter={scene.stopFilter}
          selectedId={scene.selectedStopId}
          onSelect={onSelectStop}
        />
      )}

      {scene.showVehicles && (
        <VehicleMarkers
          vehicles={vehicles as LiveVehicle[] | undefined}
          geometryByCode={geometryByCode}
          highlightRoutes={scene.highlightRoutes}
          onSelect={onSelectVehicle}
        />
      )}

      {scene.origin && (
        <PointMarker {...scene.origin} variant="origin" label={scene.origin.name} />
      )}
      {scene.destination && (
        <PointMarker
          {...scene.destination}
          variant="destination"
          label={scene.destination.name}
        />
      )}
      {scene.pendingPin && (
        <PointMarker
          {...scene.pendingPin}
          variant="pin"
          draggable
          onDragEnd={(coords) => setScene({ pendingPin: coords })}
        />
      )}

      <MapClickTarget
        enabled={scene.pinMode}
        onPick={(coords) => setScene({ pendingPin: coords })}
      />

      <FitBounds
        coords={focusCoords}
        token={focusToken}
        padding={48}
        bottomPadding={sheetCover || 48}
      />
    </ZamMap>
  );
}
