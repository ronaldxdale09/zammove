"use client";

/** One route: its corridor on the map, its loading points in order, and the
 *  units running it right now. */
import { use, useEffect, useMemo } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { ArrowLeft } from "lucide-react";
import { ClockIcon as Clock } from "@/components/icons/animated-icons";
import { Skeleton } from "@/components/ui/skeleton";
import { RouteBadge, LiveDot, Stat, EmptyState } from "@/components/commuter/bits";
import { useMapScene } from "@/components/shell/scene";
import { STOP_KIND, VEHICLE_LABEL, minutes as fmtMinutes } from "@/lib/format";
import { fareFor, formatPeso, type VehicleType } from "@/lib/fare";
import type { LngLat } from "@/lib/geo";

export default function RouteDetailPage({ params }: PageProps<"/routes/[code]">) {
  const { code } = use(params);
  const data = useQuery(api.network.routeByCode, { code });
  const live = useQuery(api.tracking.liveVehicles, { routeCode: code });
  const { setScene, resetScene, focus, setSheetHeight } = useMapScene();

  const geometry = data?.route.geometry as LngLat[] | undefined;

  useEffect(() => {
    if (!geometry) return;
    setScene({
      highlightRoutes: [code],
      dimRoutes: false,
      legs: [],
      stopFilter: [code],
      showStops: true,
    });
    focus(geometry);
    setSheetHeight("half");
    return () => resetScene();
  }, [code, geometry, setScene, resetScene, focus, setSheetHeight]);

  const orderedStops = useMemo(() => {
    if (!data) return [];
    // Terminals first and last is what a signboard implies; keep the rest as
    // the network generator ordered them along the corridor.
    return data.stops;
  }, [data]);

  if (data === undefined) {
    return (
      <div className="space-y-4 px-5 py-6" aria-label="Loading route">
        <Skeleton className="h-4 w-20" />
        <div className="flex items-start gap-3">
          <Skeleton className="h-9 w-14 rounded-md" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-3.5 w-1/2" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Skeleton className="h-12 rounded-lg" />
          <Skeleton className="h-12 rounded-lg" />
          <Skeleton className="h-12 rounded-lg" />
        </div>
        <Skeleton className="h-12 w-full rounded-xl" />
        <div className="space-y-2.5 pt-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full rounded-lg" />
          ))}
        </div>
      </div>
    );
  }
  if (data === null) {
    return (
      <div className="px-5 py-6">
        <EmptyState title="No such route">
          Route {code} isn&apos;t in the network.
        </EmptyState>
      </div>
    );
  }

  const { route } = data;
  const endToEnd = fareFor(route.distanceKm, route.vehicleType as VehicleType);

  return (
    <div className="px-5 pb-6">
      <Link
        href="/routes"
        className="text-muted-foreground hover:text-foreground -ml-1 inline-flex items-center gap-1 pt-2 pb-3 text-xs font-semibold md:pt-4"
      >
        <ArrowLeft className="size-3.5" /> All routes
      </Link>

      <header className="flex items-start gap-3">
        <RouteBadge code={route.code} color={route.color} size="lg" />
        <div className="min-w-0">
          <h1 className="display-wide text-[1.375rem] leading-tight">{route.name}</h1>
          <p className="text-muted-foreground mt-1 text-xs">
            {VEHICLE_LABEL[route.vehicleType as keyof typeof VEHICLE_LABEL]} ·{" "}
            {route.serviceStart}–{route.serviceEnd} daily
          </p>
        </div>
      </header>

      <dl className="mt-5 grid grid-cols-3 gap-3">
        <Stat label="Length" value={`${route.distanceKm} km`} />
        <Stat label="End to end" value={fmtMinutes(route.rideMinutes)} />
        <Stat
          label="Full fare"
          value={formatPeso(endToEnd.regular)}
          hint={`${formatPeso(endToEnd.discounted)} discounted`}
        />
      </dl>

      <div className="border-border mt-5 flex items-center gap-2 rounded-xl border px-3 py-2.5">
        {live && live.length > 0 ? (
          <>
            <LiveDot />
            <p className="text-sm">
              <span className="font-semibold" data-numeric>
                {live.length}
              </span>{" "}
              {live.length === 1 ? "unit" : "units"} in service ·{" "}
              <span className="text-muted-foreground">
                about {Math.round((route.rideMinutes * 2) / live.length)} min between
                jeepneys
              </span>
            </p>
          </>
        ) : (
          <>
            <Clock className="text-muted-foreground size-4" />
            <p className="text-muted-foreground text-sm">
              No unit is broadcasting on this route. Expect one about every{" "}
              <span data-numeric>{route.headwayMin} min</span> during service hours.
            </p>
          </>
        )}
      </div>

      {!route.verified && (
        <p className="text-muted-foreground border-border mt-3 rounded-lg border border-dashed px-3 py-2 text-xs leading-relaxed">
          This alignment was drawn from OpenStreetMap roads and hasn&apos;t been
          confirmed on the ground yet. If it&apos;s wrong, pin the loading points
          you actually use and the community will correct it.
        </p>
      )}

      <section className="mt-6">
        <h2 className="eyebrow mb-2">
          Loading &amp; drop points ({orderedStops.length})
        </h2>
        <ol className="relative">
          <span
            className="absolute top-3 bottom-3 left-[0.3125rem] w-0.5 rounded"
            style={{ background: route.color, opacity: 0.35 }}
          />
          {orderedStops.map((stop) => (
            <li key={stop._id} className="relative flex gap-3 py-2 pl-0">
              <span
                className="border-background relative z-10 mt-1.5 size-3 shrink-0 rounded-full border-2"
                style={{
                  background: stop.kind === "terminal" ? route.color : "var(--card)",
                  borderColor: stop.kind === "terminal" ? "var(--card)" : route.color,
                  borderWidth: stop.kind === "terminal" ? 2 : 2,
                }}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{stop.name}</p>
                <p className="text-muted-foreground text-[11px]">
                  {STOP_KIND[stop.kind]}
                  {stop.routeCodes.length > 1 &&
                    ` · transfer to ${stop.routeCodes.filter((c) => c !== code).join(", ")}`}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
