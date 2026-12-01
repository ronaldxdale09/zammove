"use client";

/**
 * Government mobility dashboard.
 *
 * Built for a desk, not a phone. It answers three questions the city cannot
 * answer today: how much service is actually on the road right now, where
 * commuters are waiting longer than the route plan promises, and where people
 * are trying to travel with no jeepney to take.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { ArrowLeft, Download } from "lucide-react";
import { DashboardIcon as BarChart3, MapIcon } from "@/components/icons/animated-icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ZamMap } from "@/components/map/zam-map";
import { RouteLines } from "@/components/map/route-lines";
import { VehicleMarkers, type LiveVehicle } from "@/components/map/vehicle-markers";
import { VintaEdge } from "@/components/brand/vinta";
import { RouteBadge, LiveDot } from "@/components/commuter/bits";
import { SimulatorControl } from "@/components/dashboard/simulator-control";
import {
  ChartLegend, HourlyBars, ServiceGapBar, StatTile,
} from "@/components/dashboard/charts";
import { useAuth } from "@/lib/auth-client";
import { clockTime } from "@/lib/format";
import type { LngLat } from "@/lib/geo";
import { cn } from "@/lib/utils";

const WINDOWS = [
  { hours: 6, label: "6 hours" },
  { hours: 24, label: "24 hours" },
  { hours: 24 * 7, label: "7 days" },
];

export default function DashboardPage() {
  const { user, token, status } = useAuth();
  const [windowHours, setWindowHours] = useState(24);

  if (status === "loading") {
    return <Centered>Checking your session…</Centered>;
  }
  if (!user || user.role !== "admin") {
    return (
      <Centered>
        <p className="mb-4">
          The mobility dashboard is for the city transport office.
        </p>
        <Button asChild>
          <Link href={user ? "/" : "/sign-in?next=/dashboard"}>
            {user ? "Back to ZamMove" : "Sign in"}
          </Link>
        </Button>
      </Centered>
    );
  }

  return <Dashboard token={token!} windowHours={windowHours} onWindow={setWindowHours} />;
}

function Dashboard({
  token,
  windowHours,
  onWindow,
}: {
  token: string;
  windowHours: number;
  onWindow: (hours: number) => void;
}) {
  const data = useQuery(api.dashboard.overview, { token, windowHours });
  const geometry = useQuery(api.network.routeGeometry, {});
  const fleet = useQuery(api.tracking.liveVehicles, {});
  const [compactView, setCompactView] = useState<"metrics" | "map">("metrics");

  const routeLines = useMemo(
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

  const exportCsv = () => {
    if (!data) return;
    const header = [
      "code", "name", "vehicle_type", "length_km", "planned_headway_min",
      "active_vehicles", "effective_headway_min", "service_gap", "trips", "passengers", "requests",
    ].join(",");
    const rows = data.byRoute.map((r) =>
      [
        r.code, `"${r.name}"`, r.vehicleType, r.distanceKm, r.plannedHeadwayMin,
        r.activeVehicles, r.effectiveHeadwayMin ?? "", r.serviceGap ?? "",
        r.trips, r.passengers, r.demand,
      ].join(","),
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `zammove-service-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-background flex h-dvh flex-col overflow-hidden">
      <VintaEdge />

      <header className="border-border flex flex-wrap items-center gap-3 border-b px-5 py-3">
        <Link href="/" aria-label="Back to ZamMove" className="text-muted-foreground">
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="eyebrow">Zamboanga City · transport operations</p>
          <h1 className="display-wide text-xl leading-none">Mobility dashboard</h1>
        </div>

        <div className="border-border flex overflow-hidden rounded-lg border" role="group" aria-label="Time range">
          {WINDOWS.map((option) => (
            <button
              key={option.hours}
              type="button"
              onClick={() => onWindow(option.hours)}
              aria-pressed={windowHours === option.hours}
              className={cn(
                "px-3 py-1.5 text-xs font-semibold transition-colors",
                windowHours === option.hours
                  ? "bg-ink text-ink-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="border-border flex overflow-hidden rounded-lg border xl:hidden" role="group" aria-label="View">
          <button
            type="button"
            onClick={() => setCompactView("metrics")}
            aria-pressed={compactView === "metrics"}
            className={cn(
              "flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold transition-colors",
              compactView === "metrics"
                ? "bg-ink text-ink-foreground"
                : "text-muted-foreground hover:bg-muted",
            )}
          >
            <BarChart3 className="size-3.5" /> Data
          </button>
          <button
            type="button"
            onClick={() => setCompactView("map")}
            aria-pressed={compactView === "map"}
            className={cn(
              "flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold transition-colors",
              compactView === "map"
                ? "bg-ink text-ink-foreground"
                : "text-muted-foreground hover:bg-muted",
            )}
          >
            <MapIcon className="size-3.5" /> Live map
          </button>
        </div>

        <Button variant="outline" size="sm" onClick={exportCsv} disabled={!data}>
          <Download className="size-3.5" /> Export CSV
        </Button>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden xl:grid-cols-[minmax(0,1fr)_28rem]">
        {/* -- left: the numbers -------------------------------------------- */}
        <div
          className={cn(
            "panel-scrollbar min-h-0 overflow-y-auto p-5",
            compactView === "map" && "hidden xl:block",
          )}
        >
          {!data ? (
            <div className="space-y-5" aria-label="Loading operations data">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-24 rounded-xl" />
                ))}
              </div>
              <Skeleton className="h-56 w-full rounded-xl" />
              <Skeleton className="h-64 w-full rounded-xl" />
            </div>
          ) : (
            <div className="space-y-6">
              <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatTile
                  label="Units in service"
                  value={data.totals.activeVehicles}
                  hint={`across ${data.totals.routesWithService} of ${data.totals.routes} routes`}
                />
                <StatTile
                  label="Average speed"
                  value={`${data.totals.avgSpeedKph} km/h`}
                  hint="fleet-wide, right now"
                />
                <StatTile
                  label="Trips requested"
                  value={data.totals.searches}
                  hint={`${data.totals.unservedSearches} with no route to offer`}
                  tone={
                    data.totals.unservedSearches > 0 ? "var(--status-warn)" : undefined
                  }
                />
                <StatTile
                  label="Network"
                  value={`${data.totals.networkKm} km`}
                  hint={`${data.totals.publishedStops} stops · ${data.totals.pendingStops} pending`}
                />
              </section>

              {/* -- supply vs demand ---------------------------------------- */}
              <section className="border-border bg-card rounded-xl border p-4">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="display-wide text-base leading-none">
                      Service against demand
                    </h2>
                    <p className="text-muted-foreground mt-1 text-xs">
                      Trips actually run, against trips commuters asked ZamMove to plan.
                    </p>
                  </div>
                  <ChartLegend />
                </div>
                <HourlyBars hours={data.hours} />
              </section>

              {/* -- underserved --------------------------------------------- */}
              {data.underserved.length > 0 && (
                <section className="border-border bg-card rounded-xl border p-4">
                  <h2 className="display-wide text-base leading-none">
                    Routes running thin
                  </h2>
                  <p className="text-muted-foreground mt-1 mb-3 text-xs">
                    Where the wait a commuter gets is longer than the route plan
                    promises — or where nothing is running at all.
                  </p>
                  <ul className="divide-border divide-y">
                    {data.underserved.map((route) => (
                      <li key={route.code} className="flex items-center gap-3 py-2.5">
                        <RouteBadge code={route.code} color={route.color} size="sm" />
                        <span className="min-w-0 flex-1 truncate text-sm">{route.name}</span>
                        <span className="text-muted-foreground shrink-0 text-[11px]" data-numeric>
                          {route.demand} requests
                        </span>
                        <ServiceGapBar gap={route.serviceGap} />
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* -- gaps ---------------------------------------------------- */}
              {data.gapClusters.length > 0 && (
                <section className="border-border bg-card rounded-xl border p-4">
                  <h2 className="display-wide text-base leading-none">
                    Demand with no route
                  </h2>
                  <p className="text-muted-foreground mt-1 mb-3 text-xs">
                    Places commuters tried to travel from, where ZamMove could not
                    offer a single jeepney. These are candidate new routes.
                  </p>
                  <ul className="space-y-2">
                    {data.gapClusters.map((cluster, i) => (
                      <li
                        key={i}
                        className="border-border flex items-start gap-3 rounded-lg border p-2.5"
                      >
                        <span
                          className="display-wide mt-0.5 shrink-0 text-lg leading-none"
                          data-numeric
                          style={{ color: "var(--status-warn)" }}
                        >
                          {cluster.count}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">
                            {cluster.fromName}
                          </span>
                          <span className="text-muted-foreground block truncate text-[11px]">
                            {cluster.examples[0]}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* -- full table ---------------------------------------------- */}
              <section className="border-border bg-card overflow-hidden rounded-xl border">
                <div className="border-border border-b p-4">
                  <h2 className="display-wide text-base leading-none">Every route</h2>
                  <p className="text-muted-foreground mt-1 text-xs">
                    The table behind every chart on this screen.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-border text-muted-foreground border-b text-left">
                        <th scope="col" className="px-4 py-2 text-[11px] font-semibold">Route</th>
                        <th scope="col" className="px-2 py-2 text-right text-[11px] font-semibold">Units</th>
                        <th scope="col" className="px-2 py-2 text-right text-[11px] font-semibold">Trips</th>
                        <th scope="col" className="px-2 py-2 text-right text-[11px] font-semibold">Riders</th>
                        <th scope="col" className="px-2 py-2 text-right text-[11px] font-semibold">Wait</th>
                        <th scope="col" className="px-4 py-2 text-right text-[11px] font-semibold">Service</th>
                      </tr>
                    </thead>
                    <tbody className="divide-border divide-y">
                      {data.byRoute.map((route) => (
                        <tr key={route.code}>
                          <th scope="row" className="px-4 py-2 text-left font-normal">
                            <span className="flex items-center gap-2">
                              <RouteBadge code={route.code} color={route.color} size="sm" />
                              <span className="truncate">{route.name}</span>
                            </span>
                          </th>
                          <td className="px-2 py-2 text-right" data-numeric>{route.activeVehicles}</td>
                          <td className="px-2 py-2 text-right" data-numeric>{route.trips}</td>
                          <td className="px-2 py-2 text-right" data-numeric>{route.passengers}</td>
                          <td className="px-2 py-2 text-right" data-numeric>
                            {route.effectiveHeadwayMin ? `${route.effectiveHeadwayMin} min` : "—"}
                          </td>
                          <td className="px-4 py-2 text-right">
                            <ServiceGapBar gap={route.serviceGap} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <SimulatorControl token={token} />

              <p className="text-muted-foreground text-[11px]">
                Updated {clockTime(data.generatedAt)} · figures cover the last{" "}
                {WINDOWS.find((w) => w.hours === windowHours)?.label ?? `${windowHours} hours`}.
              </p>
            </div>
          )}
        </div>

        {/* -- right: the live map ------------------------------------------- */}
        <aside
          className={cn(
            "border-border relative min-h-0 xl:block xl:border-l",
            compactView === "map" ? "block h-full" : "hidden",
          )}
        >
          <ZamMap>
            <RouteLines routes={routeLines} />
            <VehicleMarkers
              vehicles={fleet as LiveVehicle[] | undefined}
              geometryByCode={geometryByCode}
            />
          </ZamMap>
          <div className="bg-card/90 border-border pointer-events-none absolute top-3 left-3 rounded-lg border px-3 py-2 backdrop-blur-sm">
            <LiveDot label={`${fleet?.length ?? 0} units broadcasting`} />
          </div>
        </aside>
      </div>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-background grid h-dvh place-items-center px-8 text-center">
      <div className="max-w-xs text-sm leading-relaxed">{children}</div>
    </div>
  );
}
