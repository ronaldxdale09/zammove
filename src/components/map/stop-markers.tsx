"use client";

/**
 * Loading and drop points.
 *
 * Zamboanga has far more roadside loading points than a city map can show at
 * once, so they appear as you zoom in: terminals first, then LGU-designated
 * points, then every roadside spot. Pins still awaiting community confirmation
 * are drawn as outlines — visible, clearly not yet part of the network.
 */
import { SwapIcon as ArrowRightLeft } from "@/components/icons/animated-icons";
import { MapMarker, MarkerContent, MarkerLabel } from "@/components/ui/map";
import { LoadingBayGlyph, TerminalGlyph } from "./jeepney-icon";
import { inView, useMapViewport } from "./zam-map";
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
  terminal: 12.4,
  official: 13.6,
  loading: 14.8,
};

/** Below this, even the stops that are shown are drawn as plain dots. A city
 *  view wants to read as a network, not as a field of icons. */
const GLYPH_FROM_ZOOM = 13.9;

/** Where there is room to name the landmarks as well as the terminals. */
const LANDMARK_LABEL_ZOOM = 14.4;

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
  const { zoom, bounds } = useMapViewport();
  if (!stops) return null;

  const detailed = zoom >= GLYPH_FROM_ZOOM;

  const visible = stops.filter((stop) => {
    if (stop.status === "rejected") return false;
    if (routeFilter?.length && !stop.routeCodes.some((c) => routeFilter.includes(c))) {
      return false;
    }
    if (!inView(bounds, stop.lon, stop.lat)) return false;
    // A pin awaiting review should be easy to find and review.
    if (stop.status === "proposed") return zoom >= 12;
    return zoom >= MIN_ZOOM[stop.kind];
  });

  return (
    <>
      {visible.map((stop) => {
        const selected = selectedId === stop._id;
        const proposed = stop.status === "proposed";
        // Terminals carry the network; the LGU-designated points are the malls,
        // campuses and landmarks people navigate by. Both are worth naming once
        // there is room. Roadside stops stay anonymous — there are far too many.
        const labelled =
          showLabels &&
          (selected ||
            (zoom >= GLYPH_FROM_ZOOM && stop.kind === "terminal") ||
            (zoom >= LANDMARK_LABEL_ZOOM && stop.kind === "official"));

        return (
          <MapMarker
            key={stop._id}
            longitude={stop.lon}
            latitude={stop.lat}
            onClick={onSelect ? () => onSelect(stop) : undefined}
          >
            {/* The label has to live inside MarkerContent: that is the only
                part mapcn portals into the marker's own element. As a sibling
                it renders into the map container instead and is never seen. */}
            <MarkerContent className={cn("transition-transform", selected && "scale-115")}>
              <StopGlyph
                kind={stop.kind}
                proposed={proposed}
                selected={selected}
                detailed={detailed || selected}
              />
              {labelled && (
                <MarkerLabel
                  position="top"
                  className={cn(
                    "bg-background/85 text-foreground rounded px-1.5 py-0.5 text-[10px] font-semibold shadow-sm backdrop-blur-sm",
                    selected && "text-primary",
                  )}
                >
                  {stop.name}
                </MarkerLabel>
              )}
            </MarkerContent>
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
  detailed,
}: {
  kind: StopPin["kind"];
  proposed: boolean;
  selected: boolean;
  detailed: boolean;
}) {
  // Far out, a stop is a dot sized by how much it matters.
  if (!detailed) {
    return (
      <span
        className={cn(
          "border-background block rounded-full border-2 shadow-sm",
          proposed
            ? "border-accent size-2.5 border-dashed bg-transparent"
            : kind === "terminal"
              ? "bg-ink size-2.5"
              : kind === "official"
                ? "size-2 bg-[var(--sun)]"
                : "bg-muted-foreground size-1.5",
        )}
      />
    );
  }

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

/** A single emphasised point: origin, destination, transfer interchange, or pin. */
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
  variant: "origin" | "destination" | "transfer" | "pin";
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
        ) : variant === "transfer" ? (
          <span className="border-ink bg-card text-ink grid size-6 place-items-center rounded-full border-2 shadow-md">
            <ArrowRightLeft className="size-3" strokeWidth={2.5} />
          </span>
        ) : (
          <span className="relative block -translate-y-1/2">
            <span className="bg-accent border-ink block size-5 rounded-full border-2 shadow-lg" />
          </span>
        )}
        {label && (
          <MarkerLabel
            position={variant === "transfer" ? "bottom" : "top"}
            className={cn(
              "rounded-md px-2 py-0.5 text-[11px] font-semibold shadow-md",
              variant === "transfer"
                ? "bg-card text-foreground border-border mt-1.5 border"
                : "bg-ink text-ink-foreground mb-1.5",
            )}
          >
            {label}
          </MarkerLabel>
        )}
      </MarkerContent>
    </MapMarker>
  );
}
