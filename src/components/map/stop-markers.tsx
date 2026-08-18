"use client";

/**
 * Loading and drop points.
 *
 * Zamboanga has far more roadside loading points than a city map can show at
 * once, so they appear as you zoom in: terminals first, then LGU-designated
 * points, then every roadside spot. Pins still awaiting community confirmation
 * are drawn as outlines — visible, clearly not yet part of the network.
 */
import { useEffect, useState } from "react";
import { MapMarker, MarkerContent, MarkerLabel, useMap } from "@/components/ui/map";
import { LoadingBayGlyph, TerminalGlyph } from "./jeepney-icon";
import { cn } from "@/lib/utils";

export type StopPin = {
  _id: string;
  name: string;
  kind: "terminal" | "official" | "loading";
  lat: number;
  lon: number;
  routeCodes: string[];
  status: "published" | "proposed" | "rejected";
  approvals?: number;
};

/** Below these zooms, a stop of this kind would only add clutter. */
const MIN_ZOOM: Record<StopPin["kind"], number> = {
  terminal: 11.5,
  official: 13,
  loading: 14.5,
};

export function useMapZoom(): number {
  const { map, isLoaded } = useMap();
  const [zoom, setZoom] = useState(() => map?.getZoom() ?? 12);

  useEffect(() => {
    if (!map || !isLoaded) return;
    const update = () => setZoom(map.getZoom());
    update();
    map.on("zoom", update);
    return () => {
      map.off("zoom", update);
    };
  }, [map, isLoaded]);

  return zoom;
}

export function StopMarkers({
  stops,
  onSelect,
  selectedId,
  /** Only show stops served by these routes. */
  routeFilter,
  showLabels = true,
}: {
  stops: StopPin[] | undefined;
  onSelect?: (stop: StopPin) => void;
  selectedId?: string | null;
  routeFilter?: string[];
  showLabels?: boolean;
}) {
  const zoom = useMapZoom();
  if (!stops) return null;

  const visible = stops.filter((stop) => {
    if (stop.status === "rejected") return false;
    if (routeFilter?.length && !stop.routeCodes.some((c) => routeFilter.includes(c))) {
      return false;
    }
    // A pin awaiting review should be easy to find and review.
    if (stop.status === "proposed") return zoom >= 11.5;
    return zoom >= MIN_ZOOM[stop.kind];
  });

  return (
    <>
      {visible.map((stop) => {
        const selected = selectedId === stop._id;
        const proposed = stop.status === "proposed";
        const labelled = showLabels && zoom >= 12.5 && (stop.kind === "terminal" || selected);

        return (
          <MapMarker
            key={stop._id}
            longitude={stop.lon}
            latitude={stop.lat}
            onClick={onSelect ? () => onSelect(stop) : undefined}
          >
            <MarkerContent className={cn("transition-transform", selected && "scale-115")}>
              <StopGlyph kind={stop.kind} proposed={proposed} selected={selected} />
            </MarkerContent>

            {labelled && (
              <MarkerLabel
                position="top"
                className={cn(
                  "bg-background/90 rounded px-1 py-0.5 text-[10px] font-semibold shadow-sm backdrop-blur-sm",
                  selected && "text-primary",
                )}
              >
                {stop.name}
              </MarkerLabel>
            )}
          </MapMarker>
        );
      })}
    </>
  );
}

/**
 * Terminals get a waiting shed, designated points get Zamboanga's painted
 * yellow loading box, and ordinary roadside spots stay a plain dot so a busy
 * corridor doesn't turn into a wall of icons.
 */
function StopGlyph({
  kind,
  proposed,
  selected,
}: {
  kind: StopPin["kind"];
  proposed: boolean;
  selected: boolean;
}) {
  if (proposed) {
    return (
      <span
        className="border-accent bg-background/85 grid size-5 place-items-center rounded-[5px] border-2 border-dashed shadow-sm"
        title="Pinned by a commuter, awaiting confirmation"
      >
        <LoadingBayGlyph className="text-accent size-3" />
      </span>
    );
  }

  if (kind === "terminal") {
    return (
      <span className="bg-ink ring-background grid size-6 place-items-center rounded-[6px] shadow-md ring-2">
        <TerminalGlyph className="text-ink-foreground size-3.5" />
      </span>
    );
  }

  if (kind === "official") {
    // The yellow box, as painted on the carriageway.
    return (
      <span
        className="grid size-5 place-items-center rounded-[3px] shadow-sm"
        style={{ background: "var(--sun)", outline: "2px solid var(--ink)", outlineOffset: "-2px" }}
      >
        <LoadingBayGlyph className="text-ink size-3" />
      </span>
    );
  }

  return (
    <span
      className={cn(
        "border-background block rounded-full border-2 shadow-sm",
        selected ? "bg-primary size-3" : "bg-ink-soft size-2.5",
      )}
    />
  );
}

/** A single emphasised point: origin, destination, or a pin being placed. */
export function PointMarker({
  lat,
  lon,
  variant,
  label,
  draggable,
  onDragEnd,
}: {
  lat: number;
  lon: number;
  variant: "origin" | "destination" | "pin";
  label?: string;
  draggable?: boolean;
  onDragEnd?: (coords: { lat: number; lon: number }) => void;
}) {
  return (
    <MapMarker
      longitude={lon}
      latitude={lat}
      draggable={draggable}
      onDragEnd={onDragEnd ? (p) => onDragEnd({ lat: p.lat, lon: p.lng }) : undefined}
    >
      <MarkerContent>
        {variant === "origin" ? (
          <span className="border-primary bg-background block size-4 rounded-full border-[3px] shadow-md" />
        ) : variant === "destination" ? (
          <span className="relative block">
            <span className="bg-ink border-background block size-5 rounded-full border-2 shadow-md" />
            <span className="bg-accent absolute top-1/2 left-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full" />
          </span>
        ) : (
          <span className="relative block -translate-y-1/2">
            <span className="bg-accent border-ink block size-5 rounded-full border-2 shadow-lg" />
          </span>
        )}
      </MarkerContent>
      {label && (
        <MarkerLabel className="bg-ink text-ink-foreground rounded px-1.5 py-0.5 text-[10px] font-semibold shadow">
          {label}
        </MarkerLabel>
      )}
    </MapMarker>
  );
}
