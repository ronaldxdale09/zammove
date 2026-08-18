"use client";

/** Jeepney details — what a commuter needs to recognise the unit pulling up. */
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { RouteBadge, LiveDot, OccupancyPill, Stat } from "./bits";
import { VEHICLE_LABEL, relativeSince, minutes as fmtMinutes } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import type { LiveVehicle } from "@/components/map/vehicle-markers";

export function VehicleSheet({
  vehicle,
  onClose,
}: {
  vehicle: LiveVehicle | null;
  onClose: () => void;
}) {
  const now = useNow(15_000);
  const detail = useQuery(
    api.tracking.vehicleDetail,
    vehicle ? { tripId: vehicle.tripId as Id<"trips"> } : "skip",
  );

  return (
    <Sheet open={!!vehicle} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="bottom" className="rounded-t-2xl pb-safe sm:max-w-md">
        {vehicle && (
          <>
            <SheetHeader className="pb-2">
              <div className="flex items-center gap-2.5">
                <RouteBadge code={vehicle.routeCode} color={vehicle.color} size="lg" />
                <div className="min-w-0">
                  <SheetTitle className="display-wide truncate text-left text-lg leading-tight">
                    {vehicle.routeName}
                  </SheetTitle>
                  <p className="text-muted-foreground text-xs">
                    {VEHICLE_LABEL[vehicle.vehicleType as keyof typeof VEHICLE_LABEL] ??
                      "Jeepney"}{" "}
                    · heading{" "}
                    {vehicle.direction === "outbound" ? "out of" : "back to"} the city proper
                  </p>
                </div>
              </div>
            </SheetHeader>

            <div className="space-y-4 px-4 pb-6">
              <div className="border-border bg-muted/40 flex items-center gap-2 rounded-xl border px-3 py-2.5">
                <LiveDot />
                <p className="text-sm">
                  Broadcasting · updated {relativeSince(vehicle.updatedAt)}
                </p>
              </div>

              <dl className="grid grid-cols-3 gap-3">
                <Stat label="Body no." value={vehicle.bodyNumber} />
                <Stat label="Plate" value={vehicle.plateNumber} />
                <Stat label="Speed" value={`${Math.round(vehicle.speedKph)} km/h`} />
              </dl>

              <div className="flex items-center justify-between">
                <OccupancyPill occupancy={vehicle.occupancy} />
                {detail && (
                  <p className="text-muted-foreground text-xs">
                    On this trip for{" "}
                    <span data-numeric>
                      {fmtMinutes((now - detail.trip.startedAt) / 60000)}
                    </span>
                  </p>
                )}
              </div>

              {vehicle.simulated && (
                <p className="text-muted-foreground border-border rounded-lg border border-dashed px-3 py-2 text-xs leading-relaxed">
                  This unit is simulated. ZamMove runs a demo fleet along the real
                  route geometry so the map is never empty while drivers are still
                  joining. Real units show the driver&apos;s own GPS.
                </p>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
