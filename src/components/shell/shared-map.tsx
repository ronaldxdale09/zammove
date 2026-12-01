"use client";

/**
 * The one map instance the commuter app keeps alive. Screens describe what it
 * should show through the scene context; this renders that description.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { ZamMap, FitBounds, MapClickTarget } from "@/components/map/zam-map";
import { ZAMBOANGA } from "@/lib/map-style";
import { RouteLines, ItineraryLine, type RouteLine } from "@/components/map/route-lines";
import { StopMarkers, PointMarker, type StopPin } from "@/components/map/stop-markers";
import { VehicleMarkers, type LiveVehicle } from "@/components/map/vehicle-markers";
import {
  LocateControl,
  UserLocationMarker,
  useUserLocation,
} from "@/components/map/user-location";
import { useMapScene } from "./scene";
import { detentPx } from "./sheet-panel";
import type { LngLat } from "@/lib/geo";

export function SharedMap({
  onSelectVehicle,
  onSelectStop,
}: {
  onSelectVehicle?: (vehicle: LiveVehicle) => void;
  onSelectStop?: (stop: StopPin) => void;
}) {
  const { scene, setScene, focus, focusCoords, focusToken, sheetHeight } = useMapScene();
  const location = useUserLocation();
  const pathname = usePathname();

  // On a phone the sheet covers the bottom of the map, so an itinerary framed
  // against the full viewport would sit half-hidden behind it.
  const [sheetCover, setSheetCover] = useState(0);
  useEffect(() => {
    const measure = () =>
      setSheetCover(
        window.innerWidth < 768
          ? Math.round(detentPx(sheetHeight, window.innerHeight)) + 24
          : 0,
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
        vehicleType: r.vehicleType,
        geometry: r.geometry as LngLat[],
      })),
    [geometry],
  );

  const geometryByCode = useMemo(() => {
    const out = new Map<string, LngLat[]>();
    for (const route of routeLines) out.set(route.code, route.geometry);
    return out;
  }, [routeLines]);

  // Frame the city proper on first load, so the map fills whatever viewport it
  // has instead of sitting at one fixed zoom that only suits a phone.
  //
  // A route's own screen frames itself, and gets its data before this does —
  // the geometry query behind this is the heavier of the two. The focus token
  // is not enough to settle that race, because this effect can still be holding
  // the value from the render before that screen's focus committed. So the
  // screen that has a view of its own is named outright.
  const framesItself = pathname.startsWith("/routes/");
  const framedOnce = useRef(false);
  useEffect(() => {
    if (framedOnce.current || framesItself || focusToken !== 0 || !routeLines.length) {
      return;
    }
    framedOnce.current = true;
    focus(ZAMBOANGA.cityProper);
  }, [routeLines, focus, focusToken, framesItself]);

  return (
    <ZamMap extraControls={<LocateControl location={location} />}>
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
          routeCode={leg.routeCode}
        />
      ))}

      {scene.showStops && scene.legs.length === 0 && (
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
      {scene.transfers.map((transfer, idx) => (
        <PointMarker
          key={`${transfer.name}-${idx}`}
          {...transfer}
          variant="transfer"
          label={`Transfer · ${transfer.name}`}
        />
      ))}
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

      <UserLocationMarker fix={location.fix} settling={location.status === "locating"} />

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
