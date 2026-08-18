"use client";

/**
 * Demo fleet control.
 *
 * ZamMove's tracking is real, but a network only looks alive once drivers are
 * actually broadcasting. Until they are, this drives the seeded units along the
 * real route geometry so the map, the ETAs and this dashboard all have
 * something honest-looking to show. Simulated units are labelled as such
 * everywhere a commuter can see them.
 */
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { toast } from "sonner";
import { Play, Square, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LiveDot } from "@/components/commuter/bits";

export function SimulatorControl({ token }: { token: string }) {
  const status = useQuery(api.simulator.status, {});
  const start = useMutation(api.simulator.start);
  const stop = useMutation(api.simulator.stop);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    setBusy(true);
    try {
      if (status?.running) {
        await stop({ token });
        toast.success("Demo fleet stopped.");
      } else {
        const result = await start({ token, minutes: 120 });
        toast.success(`${result.vehicles} demo units are now running.`);
      }
    } catch (error) {
      toast.error((error as Error).message.replace(/^\[.*?\]\s*/, ""));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="border-border rounded-xl border border-dashed p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="display-wide text-base leading-none">Demo fleet</h2>
          <p className="text-muted-foreground mt-1.5 text-xs leading-relaxed">
            {status?.running ? (
              <>
                <span data-numeric>{status.simulatedVehicles}</span> simulated units
                running the real corridors
                {status.realVehicles > 0 && (
                  <>
                    , alongside <span data-numeric>{status.realVehicles}</span> real
                    ones
                  </>
                )}
                . Stops on its own after two hours.
              </>
            ) : (
              <>
                Not running.{" "}
                {status ? (
                  <>
                    <span data-numeric>{status.fleetSize}</span> units are seeded and
                    ready.
                  </>
                ) : (
                  "Checking…"
                )}
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {status?.running && <LiveDot label="Running" />}
          <Button
            variant={status?.running ? "outline" : "default"}
            size="sm"
            onClick={toggle}
            disabled={busy || !status}
          >
            {busy ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : status?.running ? (
              <Square className="size-3.5" />
            ) : (
              <Play className="size-3.5" />
            )}
            {status?.running ? "Stop demo fleet" : "Start demo fleet"}
          </Button>
        </div>
      </div>
    </section>
  );
}
