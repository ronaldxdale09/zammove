"use client";

/** A loading point: which jeepneys pass, when the next one arrives, and — for
 *  a pin still under review — whether it is really there. */
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { toast } from "sonner";
import { Check, X } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { RouteBadge, LiveDot } from "./bits";
import { STOP_KIND } from "@/lib/format";
import { useAuth } from "@/lib/auth-client";
import type { StopPin } from "@/components/map/stop-markers";

export function StopSheet({ stop, onClose }: { stop: StopPin | null; onClose: () => void }) {
  const { token, user } = useAuth();
  const arrivals = useQuery(
    api.tracking.arrivalsAtStop,
    stop && stop.status === "published" ? { stopId: stop._id as Id<"stops"> } : "skip",
  );
  const vote = useMutation(api.contributions.voteOnStop);

  const castVote = async (approve: boolean) => {
    if (!stop) return;
    try {
      const result = await vote({ token: token!, stopId: stop._id as Id<"stops">, approve });
      toast.success(
        result.status === "published"
          ? `"${stop.name}" is now part of the network.`
          : approve
            ? "Confirmed. Thanks for checking."
            : "Marked as not there.",
      );
      onClose();
    } catch (error) {
      toast.error((error as Error).message.replace(/^\[.*?\]\s*/, ""));
    }
  };

  return (
    <Sheet open={!!stop} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="bottom" className="rounded-t-2xl pb-safe sm:max-w-md">
        {stop && (
          <>
            <SheetHeader className="pb-2">
              <SheetTitle className="display-wide text-left text-lg leading-tight">
                {stop.name}
              </SheetTitle>
              <p className="text-muted-foreground text-left text-xs">
                {STOP_KIND[stop.kind]}
                {stop.status === "proposed" && " · pinned by a commuter, not yet confirmed"}
              </p>
            </SheetHeader>

            <div className="space-y-4 px-4 pb-6">
              {stop.routeCodes.length > 0 && (
                <div>
                  <p className="eyebrow mb-1.5">Jeepneys that pass here</p>
                  <div className="flex flex-wrap gap-1.5">
                    {stop.routeCodes.map((code) => (
                      <RouteBadge key={code} code={code} color="var(--ink-soft)" size="sm" />
                    ))}
                  </div>
                </div>
              )}

              {arrivals && arrivals.length > 0 && (
                <div>
                  <p className="eyebrow mb-1.5">Next arrivals</p>
                  <ul className="divide-border divide-y">
                    {arrivals.slice(0, 5).map((arrival, i) => (
                      <li key={i} className="flex items-center gap-2.5 py-2">
                        <RouteBadge code={arrival.routeCode} color={arrival.color} size="sm" />
                        <span className="min-w-0 flex-1 truncate text-sm">
                          {arrival.routeName}
                        </span>
                        {arrival.live && <LiveDot />}
                        <span className="display-wide text-sm" data-numeric>
                          {arrival.etaMinutes} min
                        </span>
                      </li>
                    ))}
                  </ul>
                  {arrivals.every((a) => !a.live) && (
                    <p className="text-muted-foreground mt-2 text-xs">
                      Estimated from the route&apos;s usual frequency — no unit is
                      broadcasting near this stop yet.
                    </p>
                  )}
                </div>
              )}

              {stop.status === "proposed" && (
                <div className="border-border rounded-xl border border-dashed p-3">
                  <p className="text-sm font-semibold">Is there really a stop here?</p>
                  <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                    Confirm only if you have seen jeepneys load or unload at this spot.
                    Three confirmations add it to the network.
                  </p>
                  {user ? (
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" className="flex-1" onClick={() => castVote(true)}>
                        <Check className="size-4" /> Yes, it&apos;s there
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        onClick={() => castVote(false)}
                      >
                        <X className="size-4" /> Not there
                      </Button>
                    </div>
                  ) : (
                    <p className="text-muted-foreground mt-3 text-xs">
                      Sign in to confirm stops.
                    </p>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
