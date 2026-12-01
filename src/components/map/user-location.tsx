"use client";

/**
 * Where the commuter is.
 *
 * The map is about vehicles moving around you, which is only useful if you can
 * see the "you". Location is never requested on load — the button asks for it,
 * and once granted the fix keeps updating and the map can follow it.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { LocateIcon as LocateFixed } from "@/components/icons/animated-icons";
import { MapMarker, MarkerContent, useMap } from "@/components/ui/map";
import { cn } from "@/lib/utils";

export type UserFix = { lat: number; lon: number; accuracy: number; heading: number | null };

export type LocationState = {
  fix: UserFix | null;
  status: "idle" | "locating" | "tracking" | "denied" | "unavailable";
  following: boolean;
};

export function useUserLocation() {
  const [state, setState] = useState<LocationState>({
    fix: null,
    status: "idle",
    following: false,
  });
  const watch = useRef<number | null>(null);

  const start = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setState((s) => ({ ...s, status: "unavailable" }));
      return;
    }
    // Already tracking — the button just re-centres.
    setState((s) => ({
      ...s,
      status: s.status === "tracking" ? "tracking" : "locating",
      following: true,
    }));
    if (watch.current !== null) return;

    watch.current = navigator.geolocation.watchPosition(
      (position) =>
        setState((s) => ({
          ...s,
          status: "tracking",
          fix: {
            lat: position.coords.latitude,
            lon: position.coords.longitude,
            accuracy: position.coords.accuracy,
            heading: position.coords.heading,
          },
        })),
      (error) =>
        setState((s) => ({
          ...s,
          status: error.code === error.PERMISSION_DENIED ? "denied" : "unavailable",
          following: false,
        })),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15_000 },
    );
  }, []);

  /** Any deliberate pan means the commuter wants to look elsewhere. */
  const stopFollowing = useCallback(
    () => setState((s) => (s.following ? { ...s, following: false } : s)),
    [],
  );

  return useMemo(() => ({ ...state, start, stopFollowing }), [state, start, stopFollowing]);
}

/** The familiar blue dot, with a halo while the fix is still settling. */
export function UserLocationMarker({ fix, settling }: { fix: UserFix | null; settling: boolean }) {
  if (!fix) return null;
  return (
    <MapMarker longitude={fix.lon} latitude={fix.lat}>
      <MarkerContent className="cursor-default">
        <span className="relative grid size-5 place-items-center">
          {settling && (
            <span className="absolute inline-flex size-5 animate-ping rounded-full bg-[var(--band-5)] opacity-50" />
          )}
          <span className="ring-background relative size-3.5 rounded-full bg-[var(--band-5)] shadow-md ring-[3px]" />
        </span>
      </MarkerContent>
    </MapMarker>
  );
}

/**
 * Locate control.
 *
 * First press asks for permission and flies in close enough to be useful —
 * street level, where the loading points and the jeepneys near you are legible.
 * After that it re-centres.
 */
export function LocateControl({
  location,
  className,
}: {
  location: ReturnType<typeof useUserLocation>;
  className?: string;
}) {
  const { map } = useMap();
  const flown = useRef(false);

  const { following, fix, start } = location;

  const onPress = () => {
    // Pressing again after the fix has landed should re-centre.
    if (following) flown.current = false;
    start();
  };

  // Driving the camera is an update to something outside React, and the first
  // fix only arrives after the press, so it belongs in an effect.
  useEffect(() => {
    if (!map) return;
    if (!following) {
      flown.current = false;
      return;
    }
    if (!fix || flown.current) return;
    flown.current = true;
    map.easeTo({
      center: [fix.lon, fix.lat],
      zoom: Math.max(map.getZoom(), 15.5),
      duration: 900,
    });
  }, [map, following, fix]);

  const busy = location.status === "locating";
  const blocked = location.status === "denied" || location.status === "unavailable";

  return (
    <button
      type="button"
      onClick={onPress}
      disabled={blocked}
      aria-label={
        blocked
          ? "Location is unavailable"
          : location.following
            ? "Re-centre on my location"
            : "Show my location"
      }
      title={blocked ? "Allow location access in your browser to use this" : undefined}
      className={cn(
        "border-border bg-background hover:bg-muted focus-visible:ring-ring grid size-8 place-items-center rounded-md border shadow-sm transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-45",
        location.following && "text-primary",
        className,
      )}
    >
      {busy ? <Loader2 className="size-4 animate-spin" /> : <LocateFixed className="size-4" />}
    </button>
  );
}
