"use client";

/**
 * Live vehicles on the map.
 *
 * The server publishes a fix every few seconds. Drawing those fixes directly
 * makes jeepneys teleport, so between updates each vehicle is advanced along
 * its own route geometry at its last reported speed. The dot on screen is
 * always the app's best estimate of where the jeepney is right now, and it
 * snaps back to the truth the moment a new fix lands.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { MapMarker, MarkerContent, MarkerTooltip } from "@/components/ui/map";
import { cumulativeKm, pointAtKm, type LngLat } from "@/lib/geo";
import { JeepneyGlyph, BusGlyph } from "./jeepney-icon";
import { inView, useMapViewport } from "./zam-map";
import { cn } from "@/lib/utils";

export type LiveVehicle = {
  _id: string;
  tripId: string;
  routeCode: string;
  routeName: string;
  color: string;
  vehicleType: string;
  bodyNumber: string;
  plateNumber: string;
  direction: "outbound" | "inbound";
  lat: number;
  lon: number;
  heading: number;
  speedKph: number;
  progressKm: number;
  occupancy: string;
  simulated: boolean;
  updatedAt: number;
};

/** A fix older than this is stale; stop extrapolating and let it sit. */
const MAX_EXTRAPOLATION_MS = 12_000;
const FRAME_MS = 90;

/**
 * Below this zoom a vehicle is a moving dot rather than a labelled plate.
 *
 * Forty plates over a city view is a wall of icons that hides the very network
 * it is drawn on. The dots still move, so the map is still visibly alive; the
 * detail arrives when you are close enough for it to mean something.
 */
const PLATE_FROM_ZOOM = 13.6;

type Animated = LiveVehicle & { lngLat: LngLat; renderedHeading: number };

export function useAnimatedVehicles(
  vehicles: LiveVehicle[] | undefined,
  geometryByCode: Map<string, LngLat[]>,
): Animated[] {
  // The animation clock is state, so the projection below stays a pure
  // function of its inputs rather than of whenever React happened to render.
  const [clock, setClock] = useState(() => Date.now());
  const frame = useRef<number>(0);
  const last = useRef(0);

  // One rAF loop for the whole fleet, throttled — 40+ markers at 60fps would
  // cost far more than the smoothness is worth on a mid-range phone.
  useEffect(() => {
    let running = true;
    const loop = (now: number) => {
      if (!running) return;
      if (now - last.current >= FRAME_MS) {
        last.current = now;
        setClock(Date.now());
      }
      frame.current = requestAnimationFrame(loop);
    };
    frame.current = requestAnimationFrame(loop);
    return () => {
      running = false;
      cancelAnimationFrame(frame.current);
    };
  }, []);

  const cumulativeByCode = useMemo(() => {
    const out = new Map<string, number[]>();
    for (const [code, geometry] of geometryByCode) out.set(code, cumulativeKm(geometry));
    return out;
  }, [geometryByCode]);

  return useMemo(() => {
    if (!vehicles) return [];
    const now = clock;

    return vehicles.map((vehicle) => {
      const geometry = geometryByCode.get(vehicle.routeCode);
      const cumulative = cumulativeByCode.get(vehicle.routeCode);
      if (!geometry || !cumulative) {
        return { ...vehicle, lngLat: [vehicle.lon, vehicle.lat] as LngLat, renderedHeading: vehicle.heading };
      }

      const elapsedMs = Math.min(MAX_EXTRAPOLATION_MS, Math.max(0, now - vehicle.updatedAt));
      const travelled = (vehicle.speedKph * elapsedMs) / 3_600_000;
      const progress =
        vehicle.progressKm + (vehicle.direction === "outbound" ? travelled : -travelled);
      const at = pointAtKm(geometry, progress, cumulative);

      return {
        ...vehicle,
        lngLat: at.point,
        renderedHeading:
          vehicle.direction === "outbound" ? at.heading : (at.heading + 180) % 360,
      };
    });
  }, [vehicles, geometryByCode, cumulativeByCode, clock]);
}

const OCCUPANCY_LABEL: Record<string, string> = {
  seats: "Seats available",
  standing: "Standing room",
  full: "Full",
};

export function VehicleMarkers({
  vehicles,
  geometryByCode,
  onSelect,
  highlightRoutes,
}: {
  vehicles: LiveVehicle[] | undefined;
  geometryByCode: Map<string, LngLat[]>;
  onSelect?: (vehicle: LiveVehicle) => void;
  /** When set, vehicles on other routes fade back. */
  highlightRoutes?: string[];
}) {
  const animated = useAnimatedVehicles(vehicles, geometryByCode);
  const { zoom, bounds } = useMapViewport();
  const detailed = zoom >= PLATE_FROM_ZOOM;

  // Nothing off-screen needs a DOM node.
  const visible = animated.filter((vehicle) =>
    inView(bounds, vehicle.lngLat[0], vehicle.lngLat[1]),
  );

  return (
    <>
      {visible.map((vehicle) => {
        const muted =
          !!highlightRoutes?.length && !highlightRoutes.includes(vehicle.routeCode);
        const Glyph = vehicle.vehicleType === "bus" ? BusGlyph : JeepneyGlyph;

        return (
          <MapMarker
            key={vehicle._id}
            longitude={vehicle.lngLat[0]}
            latitude={vehicle.lngLat[1]}
          >
            <MarkerContent
              className={cn(
                "transition-opacity duration-300",
                muted ? "opacity-20" : "opacity-100",
              )}
            >
              {/*
                Selection fires on pointer-down rather than click. A vehicle
                marker moves a pixel or two between mousedown and mouseup, so the
                element under the pointer changes and the browser never
                synthesises a click — the jeepney simply refuses to be tapped.
              */}
              <div
                role="button"
                tabIndex={0}
                aria-label={`${vehicle.routeCode}, body ${vehicle.bodyNumber}`}
                onPointerDown={onSelect ? () => onSelect(vehicle) : undefined}
                onKeyDown={
                  onSelect
                    ? (event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onSelect(vehicle);
                        }
                      }
                    : undefined
                }
                className={cn(
                  "focus-visible:ring-ring relative grid place-items-center rounded-lg focus-visible:ring-2 focus-visible:outline-none",
                  detailed ? "h-9 w-10" : "size-5",
                )}
              >
                {detailed ? (
                  <>
                    <span
                      className="absolute inset-0"
                      style={{ transform: `rotate(${vehicle.renderedHeading}deg)` }}
                    >
                      <span
                        className="absolute top-[-3px] left-1/2 size-0 -translate-x-1/2"
                        style={{
                          borderLeft: "4px solid transparent",
                          borderRight: "4px solid transparent",
                          borderBottom: `6px solid ${vehicle.color}`,
                        }}
                      />
                    </span>
                    {/* A jeepney is a wide vehicle; the plate is shaped like one. */}
                    <span
                      className="ring-background grid h-5 w-7 place-items-center rounded-[5px] shadow-md ring-2"
                      style={{ background: vehicle.color }}
                    >
                      <Glyph className="w-5 text-white" />
                    </span>
                    {vehicle.occupancy === "full" && (
                      <span className="border-background absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 bg-[var(--band-1)]" />
                    )}
                  </>
                ) : (
                  <span
                    className="ring-background block size-2.5 rounded-full shadow-sm ring-2"
                    style={{ background: vehicle.color }}
                  />
                )}
              </div>
            </MarkerContent>

            {detailed && (
              <MarkerTooltip offset={16}>
                <div className="bg-ink text-ink-foreground rounded-md px-2.5 py-1.5 text-xs shadow-lg">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="signboard px-1.5 py-0.5 text-[10px] text-white"
                      style={{ background: vehicle.color }}
                    >
                      {vehicle.routeCode}
                    </span>
                    <span className="font-semibold">Body {vehicle.bodyNumber}</span>
                  </div>
                  <div className="mt-1 text-[11px] opacity-70">
                    {OCCUPANCY_LABEL[vehicle.occupancy] ?? vehicle.occupancy} ·{" "}
                    <span data-numeric>{Math.round(vehicle.speedKph)}</span> km/h
                  </div>
                </div>
              </MarkerTooltip>
            )}
          </MapMarker>
        );
      })}
    </>
  );
}
