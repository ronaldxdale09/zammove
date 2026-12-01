"use client";

/**
 * Live Map.
 *
 * The map is the screen; this is the sheet over it. Every route, filterable by
 * the place it serves, with the ones you narrow to lit up on the map and the
 * rest pushed back. Tapping a route opens its details.
 */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { Skeleton } from "@/components/ui/skeleton";
import { LiveDot } from "@/components/commuter/bits";
import { ChevronRightIcon, JeepneyIcon } from "@/components/icons/animated-icons";
import { useMapScene } from "@/components/shell/scene";
import { cn } from "@/lib/utils";

/** "Tetuan – City Proper" → ["Tetuan", "City Proper"]. */
function endsOf(name: string): string[] {
  return name.split(/\s+[–-]\s+/).map((part) => part.trim()).filter(Boolean);
}

export default function LiveMapPage() {
  const routes = useQuery(api.network.listRoutes, {});
  const live = useQuery(api.tracking.liveVehicles, {});
  const [area, setArea] = useState<string | null>(null);
  const { setScene, resetScene } = useMapScene();

  /* The places routes start from, most-served first — the chips. "City
     Proper" is where nearly everything ends, so it filters nothing. */
  const areas = useMemo(() => {
    const counts = new Map<string, number>();
    for (const route of routes ?? []) {
      for (const end of endsOf(route.name)) {
        if (/city proper/i.test(end)) continue;
        counts.set(end, (counts.get(end) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name]) => name);
  }, [routes]);

  const shown = useMemo(() => {
    if (!routes) return [];
    if (!area) return routes;
    return routes.filter((route) => endsOf(route.name).includes(area));
  }, [routes, area]);

  const activeByRoute = useMemo(() => {
    const counts = new Map<string, number>();
    for (const vehicle of live ?? []) {
      counts.set(vehicle.routeCode, (counts.get(vehicle.routeCode) ?? 0) + 1);
    }
    return counts;
  }, [live]);

  const highlight = useMemo(
    () => (area ? shown.map((route) => route.code) : []),
    [area, shown],
  );

  useEffect(() => {
    setScene({
      legs: [],
      dimRoutes: highlight.length > 0,
      highlightRoutes: highlight,
      showStops: true,
      stopFilter: highlight,
      showVehicles: true,
    });
  }, [highlight, setScene]);

  useEffect(() => () => resetScene(), [resetScene]);

  return (
    <div className="px-4 pb-6 md:px-6">
      <header className="flex items-center justify-between pt-1 pb-3 md:pt-6">
        <h2 className="section-title text-[1.375rem] md:text-[1.75rem]">Jeepney Routes</h2>
        {live && live.length > 0 && <LiveDot label={`${live.length} live`} />}
      </header>

      {/* -- area chips ---------------------------------------------------- */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:-mx-6 md:px-6">
        <Chip active={area === null} onClick={() => setArea(null)}>
          All Routes
        </Chip>
        {areas.map((name) => (
          <Chip key={name} active={area === name} onClick={() => setArea(area === name ? null : name)}>
            {name}
          </Chip>
        ))}
      </div>

      {/* -- the list ------------------------------------------------------ */}
      <ul className="mt-3 space-y-2.5">
        {!routes &&
          Array.from({ length: 5 }).map((_, i) => (
            <li key={i}>
              <Skeleton className="h-[4.25rem] w-full rounded-2xl" />
            </li>
          ))}

        {shown.map((route) => {
          const active = activeByRoute.get(route.code) ?? 0;
          return (
            <li key={route._id}>
              <Link
                href={`/routes/${route.code}`}
                className="group bg-card border-border hover:border-primary/30 focus-visible:ring-ring flex items-center gap-4 rounded-2xl border px-4 py-3 shadow-(--shadow-card) transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                <span
                  className="grid size-11 shrink-0 place-items-center rounded-xl"
                  style={{ background: `color-mix(in srgb, ${route.color} 14%, transparent)`, color: route.color }}
                >
                  <JeepneyIcon size={24} strokeWidth={2} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base leading-tight font-bold">
                    Route {route.code.replace(/^R/i, "")}
                  </span>
                  <span className="text-muted-foreground block truncate text-sm">{route.name}</span>
                </span>
                {active > 0 && (
                  <span className="text-live flex shrink-0 items-center gap-1 text-xs font-semibold" data-numeric>
                    <span className="bg-live size-1.5 rounded-full" aria-hidden />
                    {active}
                  </span>
                )}
                <ChevronRightIcon size={20} className="text-foreground/60 shrink-0" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "focus-visible:ring-ring h-9 shrink-0 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:outline-none",
        active
          ? "bg-primary text-primary-foreground"
          : "bg-secondary text-foreground/80 hover:bg-maroon-soft hover:text-primary",
      )}
    >
      {children}
    </button>
  );
}
