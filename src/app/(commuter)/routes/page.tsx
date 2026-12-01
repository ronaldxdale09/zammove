"use client";

/** Every route in the city, with the ones running right now called out. */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { RouteBadge, LiveDot, EmptyState } from "@/components/commuter/bits";
import { useMapScene } from "@/components/shell/scene";
import { VEHICLE_LABEL } from "@/lib/format";
import { SearchIcon as Search } from "@/components/icons/animated-icons";

export default function RoutesPage() {
  const routes = useQuery(api.network.listRoutes, {});
  const live = useQuery(api.tracking.liveVehicles, {});
  const [query, setQuery] = useState("");
  const { setScene, resetScene } = useMapScene();

  useEffect(() => {
    setScene({ dimRoutes: false, highlightRoutes: [], legs: [], showStops: true, stopFilter: [] });
    return () => resetScene();
  }, [setScene, resetScene]);

  const activeByRoute = useMemo(() => {
    const counts = new Map<string, number>();
    for (const vehicle of live ?? []) {
      counts.set(vehicle.routeCode, (counts.get(vehicle.routeCode) ?? 0) + 1);
    }
    return counts;
  }, [live]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!routes) return [];
    if (!needle) return routes;
    return routes.filter(
      (route) =>
        route.name.toLowerCase().includes(needle) ||
        route.code.toLowerCase().includes(needle),
    );
  }, [routes, query]);

  return (
    <div className="px-5 pb-6">
      <header className="pt-4 pb-3 md:pt-6">
        {/* On a phone the header already names the screen. */}
        <p className="eyebrow max-md:hidden">Ruta de jeep</p>
        <h1 className="section-title mt-1 text-[1.75rem] max-md:hidden">Routes</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Tap a route to see its corridor, loading points and units in service.
        </p>
      </header>

      <div className="relative mb-3">
        <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search a route or barangay"
          className="h-11 rounded-xl pl-9"
          aria-label="Search routes"
        />
      </div>

      {!routes && (
        <div className="space-y-2" aria-label="Loading routes">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-[4.25rem] w-full rounded-xl" />
          ))}
        </div>
      )}

      {routes && filtered.length === 0 && (
        <EmptyState title="No route matched">
          Try a barangay name like Tetuan, Guiwan or Recodo.
        </EmptyState>
      )}

      <ul className="space-y-2">
        {filtered.map((route) => {
          const active = activeByRoute.get(route.code) ?? 0;
          return (
            <li key={route._id}>
              <Link
                href={`/routes/${route.code}`}
                className="border-border bg-card hover:border-foreground/25 focus-visible:ring-ring flex items-center gap-3 rounded-xl border p-3 transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                <RouteBadge code={route.code} color={route.color} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{route.name}</p>
                  <p className="text-muted-foreground mt-0.5 truncate text-xs" data-numeric>
                    {VEHICLE_LABEL[route.vehicleType as keyof typeof VEHICLE_LABEL]} ·{" "}
                    {route.distanceKm} km · every ~{route.headwayMin} min
                  </p>
                </div>
                {active > 0 ? (
                  <span className="flex shrink-0 items-center gap-1.5">
                    <LiveDot />
                    <span className="display-wide text-sm" data-numeric>
                      {active}
                    </span>
                  </span>
                ) : (
                  <span className="text-muted-foreground shrink-0 text-[11px]">
                    No units
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
