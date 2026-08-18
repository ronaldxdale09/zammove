"use client";

/**
 * "Where do I ride?"
 *
 * Two fields and an answer. Everything else on this screen exists to make the
 * answer trustworthy: the loading point by name, the fare, and — when a unit is
 * broadcasting — how many minutes until it reaches you.
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { ArrowUpDown, Search, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlaceSearch, type Place } from "@/components/commuter/place-search";
import {
  ItineraryCard,
  ItinerarySteps,
  type Plan,
} from "@/components/commuter/itinerary-card";
import { EmptyState, LiveDot } from "@/components/commuter/bits";
import { ZamMoveLogo } from "@/components/brand/vinta";
import { useMapScene } from "@/components/shell/scene";
import type { LngLat } from "@/lib/geo";

export default function RidePage() {
  const [from, setFrom] = useState<Place | null>(null);
  const [to, setTo] = useState<Place | null>(null);
  const [submitted, setSubmitted] = useState<{ from: Place; to: Place } | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);

  const { setScene, resetScene, focus, setSheetHeight } = useMapScene();
  const recordSearch = useMutation(api.trips.recordSearch);
  const stats = useQuery(api.network.networkStats, {});

  const result = useQuery(
    api.planner.plan,
    submitted
      ? {
          fromLat: submitted.from.lat,
          fromLon: submitted.from.lon,
          fromName: submitted.from.name,
          toLat: submitted.to.lat,
          toLon: submitted.to.lon,
          toName: submitted.to.name,
        }
      : "skip",
  );

  const plans = (result?.itineraries ?? []) as Plan[];
  /* Derived, not stored: a stale choice from a previous search simply falls
     back to the best plan rather than needing an effect to clear it. */
  const selected = plans.find((p) => p.id === chosen) ?? plans[0] ?? null;

  /* Log what people asked for, including the trips we couldn't serve. */
  useEffect(() => {
    if (!submitted || !result) return;
    void recordSearch({
      fromName: submitted.from.name,
      toName: submitted.to.name,
      fromLat: submitted.from.lat,
      fromLon: submitted.from.lon,
      toLat: submitted.to.lat,
      toLon: submitted.to.lon,
      suggestedRoutes: result.itineraries[0]?.routeCodes ?? [],
    });
  }, [submitted, result, recordSearch]);

  /* Paint the chosen itinerary onto the shared map. */
  useEffect(() => {
    if (!submitted || !selected) return;

    const legs = selected.legs.map((leg, i) => ({
      id: `leg-${i}`,
      path: leg.path as LngLat[],
      color: leg.type === "ride" ? leg.color : "#55716f",
      walking: leg.type === "walk",
    }));

    setScene({
      legs,
      dimRoutes: true,
      highlightRoutes: selected.routeCodes,
      origin: { ...submitted.from, name: submitted.from.name },
      destination: { ...submitted.to, name: submitted.to.name },
      stopFilter: selected.routeCodes,
    });
    focus(legs.flatMap((leg) => leg.path));
  }, [submitted, selected, setScene, focus]);

  useEffect(() => {
    if (!submitted) resetScene();
  }, [submitted, resetScene]);

  const canSearch = !!from && !!to;
  const loading = !!submitted && result === undefined;

  const swap = () => {
    setFrom(to);
    setTo(from);
    if (submitted) setSubmitted(to && from ? { from: to, to: from } : null);
  };

  const search = () => {
    if (!from || !to) return;
    setSubmitted({ from, to });
    setChosen(null);
    setSheetHeight("half");
  };

  return (
    <div className="px-5 pb-6">
      <header className="flex items-center justify-between pt-1 pb-4 md:pt-3">
        <div>
          <p className="eyebrow">Bien buenas · Zamboanga City</p>
          <h1 className="display-wide mt-1 text-[1.5rem] leading-none">
            Donde tu anda?
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">Where are you headed?</p>
        </div>
        <ZamMoveLogo compact className="text-foreground md:hidden" />
      </header>

      {/* -- the two questions ------------------------------------------- */}
      <div className="relative space-y-3">
        <PlaceSearch
          label="From"
          tone="origin"
          value={from}
          onChange={setFrom}
          placeholder="KCC Mall, Tetuan, my location…"
        />
        <PlaceSearch
          label="To"
          tone="destination"
          value={to}
          onChange={setTo}
          placeholder="Pasonanca, Divisoria, WMSU…"
        />

        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Swap origin and destination"
          onClick={swap}
          disabled={!from && !to}
          className="bg-card absolute top-1/2 right-2 z-20 size-8 -translate-y-1/2 rounded-full shadow-sm"
        >
          <ArrowUpDown className="size-3.5" />
        </Button>
      </div>

      <Button
        type="button"
        onClick={search}
        disabled={!canSearch || loading}
        className="mt-4 h-12 w-full rounded-xl text-base font-semibold"
      >
        {loading ? (
          <>
            <Loader2 className="size-4 animate-spin" /> Finding your jeepney…
          </>
        ) : (
          <>
            <Search className="size-4" /> Find my jeepney
          </>
        )}
      </Button>

      {/* -- results ------------------------------------------------------ */}
      {submitted && (
        <section className="mt-6" aria-live="polite">
          {loading && (
            <p className="text-muted-foreground text-sm">Checking every route…</p>
          )}

          {result?.note && (
            <EmptyState title="No jeepney goes there yet">{result.note}</EmptyState>
          )}

          {plans.length > 0 && (
            <>
              <div className="mb-2 flex items-baseline justify-between">
                <h2 className="eyebrow">
                  {plans.length} {plans.length === 1 ? "way" : "ways"} to get there
                </h2>
                {plans.some((p) => p.live) && <LiveDot label="Live arrivals" />}
              </div>

              <div className="space-y-2">
                {plans.map((plan, i) => (
                  <ItineraryCard
                    key={plan.id}
                    plan={plan}
                    rank={i}
                    selected={plan.id === selected?.id}
                    onSelect={() => {
                      setChosen(plan.id);
                      setSheetHeight("half");
                    }}
                  />
                ))}
              </div>

              {selected && (
                <div className="border-border mt-6 border-t pt-5">
                  <h2 className="eyebrow mb-3">Step by step</h2>
                  <ItinerarySteps plan={selected} />
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* -- idle state: what this network actually is --------------------- */}
      {!submitted && (
        <section className="mt-7">
          <h2 className="eyebrow mb-2">The network today</h2>
          <p className="text-muted-foreground text-sm leading-relaxed">
            {stats ? (
              <>
                <span className="text-foreground font-semibold" data-numeric>
                  {stats.routes}
                </span>{" "}
                jeepney routes,{" "}
                <span className="text-foreground font-semibold" data-numeric>
                  {stats.km} km
                </span>{" "}
                of corridor and{" "}
                <span className="text-foreground font-semibold" data-numeric>
                  {stats.stops}
                </span>{" "}
                loading points across Zamboanga — mapped from OpenStreetMap and
                corrected by the people who ride them.
                {stats.liveVehicles > 0 && (
                  <>
                    {" "}
                    <span className="text-live font-semibold" data-numeric>
                      {stats.liveVehicles}
                    </span>{" "}
                    units are broadcasting right now.
                  </>
                )}
              </>
            ) : (
              "Loading the network…"
            )}
          </p>
          {stats && stats.proposedStops > 0 && (
            <p className="text-muted-foreground mt-3 text-sm">
              <span className="text-foreground font-semibold" data-numeric>
                {stats.proposedStops}
              </span>{" "}
              pinned stops are waiting for someone to confirm them.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
