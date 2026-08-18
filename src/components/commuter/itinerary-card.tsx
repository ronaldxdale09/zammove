"use client";

/**
 * A trip plan, drawn as a vinta sail.
 *
 * Each leg is one band, and a band's height is its share of the journey. So the
 * shape itself answers the question people actually ask before committing to a
 * trip — how much of this is riding, and how much of it is me walking and
 * waiting in the sun — before they read a single number.
 */
import { ChevronRight, Footprints, Timer } from "lucide-react";
import { RouteBadge, LiveDot, OccupancyPill } from "./bits";
import { minutes as fmtMinutes, km as fmtKm, arrivalAt } from "@/lib/format";
import { formatPeso } from "@/lib/fare";
import { cn } from "@/lib/utils";

export type PlanLeg =
  | {
      type: "walk";
      fromName: string;
      toName: string;
      minutes: number;
      km: number;
      path: [number, number][];
    }
  | {
      type: "ride";
      routeCode: string;
      routeName: string;
      color: string;
      vehicleType: string;
      boardStop: { name: string; lat: number; lon: number; kind: string };
      alightStop: { name: string; lat: number; lon: number; kind: string };
      direction: string;
      minutes: number;
      km: number;
      waitMinutes: number;
      fare: { regular: number; discounted: number };
      path: [number, number][];
      nextVehicle: {
        bodyNumber: string;
        plateNumber: string;
        etaMinutes: number;
        occupancy: string;
        lat: number;
        lon: number;
      } | null;
    };

export type Plan = {
  id: string;
  legs: PlanLeg[];
  totalMinutes: number;
  walkMinutes: number;
  rideMinutes: number;
  waitMinutes: number;
  walkKm: number;
  transfers: number;
  fare: { regular: number; discounted: number };
  routeCodes: string[];
  live: boolean;
};

const WALK_BAND = "var(--muted-foreground)";

/** Waiting is part of the journey, so it gets its own band above each ride. */
function bands(plan: Plan) {
  const out: { key: string; minutes: number; color: string; walking: boolean }[] = [];
  for (const [i, leg] of plan.legs.entries()) {
    if (leg.type === "walk") {
      out.push({ key: `w${i}`, minutes: leg.minutes, color: WALK_BAND, walking: true });
    } else {
      if (leg.waitMinutes > 0) {
        out.push({ key: `q${i}`, minutes: leg.waitMinutes, color: `${leg.color}55`, walking: false });
      }
      out.push({ key: `r${i}`, minutes: leg.minutes, color: leg.color, walking: false });
    }
  }
  return out;
}

export function ItinerarySail({ plan, className }: { plan: Plan; className?: string }) {
  const stack = bands(plan);
  const total = stack.reduce((sum, b) => sum + b.minutes, 0) || 1;

  return (
    <div className={cn("relative flex h-full w-11 shrink-0 flex-col", className)} aria-hidden>
      <div
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
        // The sail: bands clipped to a leaning triangle, the way it is sewn.
        style={{ clipPath: "polygon(100% 0%, 100% 100%, 0% 100%)" }}
      >
        {stack.map((band) => (
          <div
            key={band.key}
            style={{
              flexGrow: band.minutes / total,
              background: band.color,
              // Walking reads as texture, not as a solid band of colour.
              backgroundImage: band.walking
                ? "repeating-linear-gradient(45deg, transparent 0 3px, rgba(255,255,255,.45) 3px 6px)"
                : undefined,
            }}
          />
        ))}
      </div>
      {/* Mast down the leech of the sail. */}
      <span className="bg-foreground/25 absolute inset-y-0 right-0 w-px" />
    </div>
  );
}

export function ItineraryCard({
  plan,
  rank,
  selected,
  onSelect,
}: {
  plan: Plan;
  rank: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const firstRide = plan.legs.find((leg): leg is Extract<PlanLeg, { type: "ride" }> =>
    leg.type === "ride",
  );
  const walkOnly = !firstRide;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "border-border bg-card w-full rounded-xl border p-3 text-left transition-all",
        "hover:border-foreground/25 focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
        selected && "border-primary ring-primary/25 ring-2",
      )}
    >
      <div className="flex gap-3">
        <ItinerarySail plan={plan} className="min-h-[5.5rem] self-stretch" />

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="display-wide text-2xl leading-none" data-numeric>
              {fmtMinutes(plan.totalMinutes)}
            </p>
            <p className="text-muted-foreground text-xs">
              arrive ~<time data-numeric>{arrivalAt(plan.totalMinutes)}</time>
            </p>
          </div>

          {/* The answer, in the order a commuter needs it. */}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {walkOnly ? (
              <span className="text-muted-foreground inline-flex items-center gap-1 text-xs font-medium">
                <Footprints className="size-3.5" /> Walk the whole way
              </span>
            ) : (
              plan.legs
                .filter((leg): leg is Extract<PlanLeg, { type: "ride" }> => leg.type === "ride")
                .map((leg, i) => (
                  <span key={leg.routeCode + i} className="inline-flex items-center gap-1.5">
                    {i > 0 && <ChevronRight className="text-muted-foreground size-3" />}
                    <RouteBadge code={leg.routeCode} color={leg.color} size="sm" />
                  </span>
                ))
            )}
            {rank === 0 && !walkOnly && (
              <span className="bg-accent text-accent-foreground ml-auto rounded px-1.5 py-0.5 text-[10px] font-bold">
                Best
              </span>
            )}
          </div>

          <dl className="text-muted-foreground mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
            <div className="flex items-center gap-1">
              <Footprints className="size-3" />
              <dt className="sr-only">Walking</dt>
              <dd data-numeric>
                {plan.walkKm > 0 ? fmtKm(plan.walkKm) : "No walk"}
              </dd>
            </div>
            {plan.waitMinutes > 0 && (
              <div className="flex items-center gap-1">
                <Timer className="size-3" />
                <dt className="sr-only">Waiting</dt>
                <dd data-numeric>{plan.waitMinutes} min</dd>
              </div>
            )}
            {!walkOnly && (
              <>
                <div>
                  <dt className="sr-only">Fare</dt>
                  <dd className="text-foreground font-semibold" data-numeric>
                    {formatPeso(plan.fare.regular)}
                  </dd>
                </div>
                <div>
                  <dt className="sr-only">Transfers</dt>
                  <dd>{plan.transfers === 0 ? "No transfer" : `${plan.transfers} transfer`}</dd>
                </div>
              </>
            )}
            {plan.live && (
              <div className="ml-auto">
                <LiveDot label="Live" />
              </div>
            )}
          </dl>
        </div>
      </div>
    </button>
  );
}

/** The chosen plan, step by step — what to do, in order. */
export function ItinerarySteps({ plan }: { plan: Plan }) {
  return (
    <ol className="space-y-0">
      {plan.legs.map((leg, i) => (
        <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
          {/* Connector between steps. */}
          {i < plan.legs.length - 1 && (
            <span className="bg-border absolute top-7 bottom-0 left-[0.6875rem] w-px" />
          )}

          <span
            className={cn(
              "relative z-10 mt-0.5 grid size-6 shrink-0 place-items-center rounded-full",
              leg.type === "walk" ? "bg-muted text-muted-foreground" : "text-white",
            )}
            style={leg.type === "ride" ? { background: leg.color } : undefined}
          >
            {leg.type === "walk" ? (
              <Footprints className="size-3.5" />
            ) : (
              <span className="text-[10px] font-bold">{leg.routeCode.replace(/^R/, "")}</span>
            )}
          </span>

          <div className="min-w-0 flex-1">
            {leg.type === "walk" ? (
              <>
                <p className="text-sm leading-snug font-semibold">
                  Walk to {leg.toName}
                </p>
                <p className="text-muted-foreground mt-0.5 text-xs" data-numeric>
                  {fmtMinutes(leg.minutes)} · {fmtKm(leg.km)}
                </p>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <RouteBadge code={leg.routeCode} color={leg.color} size="sm" />
                  <p className="text-sm leading-snug font-semibold">{leg.routeName}</p>
                </div>
                <p className="mt-1 text-sm leading-snug">
                  Board at <span className="font-semibold">{leg.boardStop.name}</span>
                </p>
                <p className="text-sm leading-snug">
                  Get off at <span className="font-semibold">{leg.alightStop.name}</span>
                </p>

                <div className="text-muted-foreground mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span data-numeric>{fmtMinutes(leg.minutes)} ride</span>
                  <span data-numeric>{fmtKm(leg.km)}</span>
                  <span className="text-foreground font-semibold" data-numeric>
                    {formatPeso(leg.fare.regular)}
                  </span>
                  <span className="text-muted-foreground">
                    ({formatPeso(leg.fare.discounted)} discounted)
                  </span>
                </div>

                {leg.nextVehicle ? (
                  <div className="border-border bg-muted/40 mt-2 flex items-center gap-2 rounded-lg border px-2.5 py-2">
                    <LiveDot />
                    <div className="min-w-0 flex-1 text-xs">
                      <p className="font-semibold">
                        Body {leg.nextVehicle.bodyNumber} arriving in{" "}
                        <span data-numeric>{leg.nextVehicle.etaMinutes} min</span>
                      </p>
                      <p className="text-muted-foreground mt-0.5">
                        <OccupancyPill occupancy={leg.nextVehicle.occupancy} />
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-muted-foreground mt-1.5 text-xs">
                    No unit broadcasting on this route yet — expect one about every{" "}
                    <span data-numeric>{leg.waitMinutes * 2} min</span>.
                  </p>
                )}
              </>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
