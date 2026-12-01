"use client";

/**
 * A trip plan, rendered with an honest proportional journey bar.
 *
 * Each segment's width matches its actual share of travel time — walking,
 * waiting, riding, and transfers — so commuters can compare options at a glance
 * without geometric distortion, and expand step-by-step directions inline.
 */
import { ChevronDown, Footprints } from "lucide-react";
import { AboutIcon as Info, ChevronRightIcon as ChevronRight, ClockIcon as Clock, SwapIcon as ArrowRightLeft } from "@/components/icons/animated-icons";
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
      headwayMin?: number;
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
  transferMinutes?: number;
  walkKm: number;
  transfers: number;
  fare: { regular: number; discounted: number };
  routeCodes: string[];
  live: boolean;
};

type BarSegment = {
  key: string;
  minutes: number;
  color: string;
  kind: "walk" | "wait" | "ride" | "transfer";
  label: string;
};

function segmentsOf(plan: Plan): BarSegment[] {
  const out: BarSegment[] = [];
  const transferPerHop =
    plan.transfers > 0 ? Math.round((plan.transferMinutes ?? 0) / plan.transfers) : 0;
  let rideSeen = 0;

  for (const [i, leg] of plan.legs.entries()) {
    if (leg.type === "walk") {
      out.push({
        key: `w${i}`,
        minutes: leg.minutes,
        color: "var(--muted-foreground)",
        kind: "walk",
        label: `Walk ${leg.minutes} min`,
      });
    } else {
      if (rideSeen > 0 && transferPerHop > 0) {
        out.push({
          key: `t${i}`,
          minutes: transferPerHop,
          color: "var(--border)",
          kind: "transfer",
          label: `Transfer ${transferPerHop} min`,
        });
      }
      if (leg.waitMinutes > 0) {
        out.push({
          key: `q${i}`,
          minutes: leg.waitMinutes,
          color: leg.color,
          kind: "wait",
          label: `Wait ~${leg.waitMinutes} min`,
        });
      }
      out.push({
        key: `r${i}`,
        minutes: leg.minutes,
        color: leg.color,
        kind: "ride",
        label: `${leg.routeCode} ${leg.minutes} min`,
      });
      rideSeen += 1;
    }
  }
  return out;
}

/** Proportional horizontal bar: each minute gets equal width. */
export function ItineraryBar({ plan, className }: { plan: Plan; className?: string }) {
  const segments = segmentsOf(plan);
  const total = segments.reduce((sum, s) => sum + s.minutes, 0) || 1;

  return (
    <div
      className={cn("flex h-2 w-full items-stretch gap-0.5 overflow-hidden rounded-full", className)}
      aria-hidden
    >
      {segments.map((seg) => (
        <span
          key={seg.key}
          title={seg.label}
          className="min-w-[4px] rounded-full"
          style={{
            flexGrow: seg.minutes / total,
            backgroundColor:
              seg.kind === "wait"
                ? `color-mix(in srgb, ${seg.color} 30%, transparent)`
                : seg.kind === "walk"
                  ? "color-mix(in srgb, var(--muted-foreground) 40%, transparent)"
                  : seg.color,
            backgroundImage:
              seg.kind === "walk"
                ? "repeating-linear-gradient(45deg, transparent 0 3px, rgba(255,255,255,.55) 3px 6px)"
                : undefined,
          }}
        />
      ))}
    </div>
  );
}

/** Backwards-compatible alias used by assistant recaps. */
export const ItinerarySail = ItineraryBar;

/** Short corridor / transfer summary so commuters recognise the route immediately. */
function routeSummary(plan: Plan): string | null {
  const rides = plan.legs.filter(
    (leg): leg is Extract<PlanLeg, { type: "ride" }> => leg.type === "ride",
  );
  if (rides.length === 0) return null;
  if (rides.length === 1) return rides[0].routeName;
  const firstLabel = rides[0].routeName.split(/\s*[–—-]\s*/)[0];
  return `${firstLabel} · transfer at ${rides[0].alightStop.name}`;
}

export function ItineraryCard({
  plan,
  rank,
  selected,
  onSelect,
  expanded = false,
}: {
  plan: Plan;
  rank: number;
  selected: boolean;
  onSelect: () => void;
  /** Render step-by-step directions inline inside the selected card. */
  expanded?: boolean;
}) {
  const rides = plan.legs.filter(
    (leg): leg is Extract<PlanLeg, { type: "ride" }> => leg.type === "ride",
  );
  const walkOnly = rides.length === 0;
  const summary = routeSummary(plan);

  return (
    <article
      className={cn(
        "border-border bg-card overflow-hidden rounded-xl border transition-all",
        selected
          ? "border-primary ring-primary/20 shadow-xs ring-2"
          : "hover:border-foreground/25",
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-expanded={expanded}
        aria-pressed={selected}
        className="focus-visible:ring-ring w-full p-3.5 text-left focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
      >
        {/* Row 1: Duration + Best badge + Arrival & Fare */}
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <p className="display-wide text-2xl leading-none" data-numeric>
              {fmtMinutes(plan.totalMinutes)}
            </p>
            {rank === 0 && !walkOnly && (
              <span className="bg-accent text-accent-foreground rounded-md px-1.5 py-0.5 text-[11px] leading-none font-bold">
                Best
              </span>
            )}
            {plan.live && <LiveDot label="Live" />}
          </div>

          <div className="flex items-baseline gap-2.5">
            {!walkOnly && (
              <span className="text-foreground text-sm font-bold" data-numeric>
                {formatPeso(plan.fare.regular)}
              </span>
            )}
            <span className="text-muted-foreground text-xs">
              ~<time data-numeric>{arrivalAt(plan.totalMinutes)}</time>
            </span>
          </div>
        </div>

        {/* Row 2: Route badges + corridor / transfer landmark */}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {walkOnly ? (
              <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs font-semibold">
                <Footprints className="size-3.5" /> Walk the whole way
              </span>
            ) : (
              rides.map((leg, i) => (
                <span key={leg.routeCode + i} className="inline-flex items-center gap-1">
                  {i > 0 && <ChevronRight className="text-muted-foreground size-3.5" />}
                  <RouteBadge code={leg.routeCode} color={leg.color} size="sm" />
                </span>
              ))
            )}
          </div>

          <ChevronDown
            className={cn(
              "text-muted-foreground size-4 shrink-0 transition-transform duration-200",
              expanded && "text-primary rotate-180",
            )}
            aria-hidden
          />
        </div>

        {summary && (
          <p className="text-foreground/85 mt-1.5 truncate text-xs font-medium">{summary}</p>
        )}

        {/* Row 3: Honest proportional journey bar */}
        <ItineraryBar plan={plan} className="mt-2.5" />

        {/* Row 4: Scannable, explicitly labelled metadata */}
        <dl className="text-muted-foreground mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {plan.walkKm > 0 && (
            <div className="flex items-center gap-1">
              <Footprints className="size-3.5" />
              <dt className="sr-only">Walking</dt>
              <dd data-numeric>{fmtKm(plan.walkKm)} walk</dd>
            </div>
          )}
          {plan.waitMinutes > 0 && (
            <div className="flex items-center gap-1">
              <Clock className="size-3.5" />
              <dt className="sr-only">Estimated wait</dt>
              <dd data-numeric>~{plan.waitMinutes} min wait</dd>
            </div>
          )}
          {!walkOnly && (
            <div>
              <dt className="sr-only">Transfers</dt>
              <dd className={plan.transfers === 0 ? "text-live font-medium" : undefined}>
                {plan.transfers === 0
                  ? "Direct"
                  : `${plan.transfers} ${plan.transfers === 1 ? "transfer" : "transfers"}`}
              </dd>
            </div>
          )}
          {!walkOnly && plan.fare.discounted !== plan.fare.regular && (
            <div className="ml-auto">
              <dt className="sr-only">Discounted fare</dt>
              <dd data-numeric>{formatPeso(plan.fare.discounted)} disc.</dd>
            </div>
          )}
        </dl>
      </button>

      {expanded && (
        <div className="border-border bg-muted/25 border-t px-3.5 pt-3.5 pb-4">
          <p className="eyebrow mb-3">Step by step</p>
          <ItinerarySteps plan={plan} />
        </div>
      )}
    </article>
  );
}

/** The chosen plan, step by step — what to do, in order. */
export function ItinerarySteps({ plan }: { plan: Plan }) {
  const transferPerHop =
    plan.transfers > 0 ? Math.round((plan.transferMinutes ?? 0) / plan.transfers) : 0;
  const hasAnyUnbroadcast = plan.legs.some((leg) => leg.type === "ride" && !leg.nextVehicle);

  return (
    <div className="space-y-3">
      <ol className="space-y-0">
        {plan.legs.map((leg, i) => {
          const isSecondOrLaterRide =
            leg.type === "ride" && plan.legs.slice(0, i).some((prev) => prev.type === "ride");

          const headway =
            leg.type === "ride"
              ? (leg.headwayMin ?? Math.max(4, (leg.waitMinutes - 1) * 2))
              : null;

          return (
            <li key={i} className="space-y-0">
              {isSecondOrLaterRide && leg.type === "ride" && (
                <div className="relative flex gap-3 pb-3.5">
                  <span className="bg-border absolute top-6 bottom-0 left-[0.5625rem] w-px border-l border-dashed" />
                  <span className="border-border bg-card text-muted-foreground relative z-10 mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border">
                    <ArrowRightLeft className="size-3" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold">
                      Transfer at {leg.boardStop.name}
                    </p>
                    <p className="text-muted-foreground mt-0.5 text-xs" data-numeric>
                      {transferPerHop > 0
                        ? `~${transferPerHop} min change + ~${leg.waitMinutes} min wait`
                        : `~${leg.waitMinutes} min wait for ${leg.routeCode}`}
                    </p>
                  </div>
                </div>
              )}

              <div className="relative flex gap-3 pb-4 last:pb-0">
                {i < plan.legs.length - 1 && (
                  <span
                    className="absolute top-6 bottom-0 left-[0.5625rem] w-[2px] rounded-full"
                    style={{
                      background:
                        leg.type === "ride"
                          ? `color-mix(in srgb, ${leg.color} 45%, transparent)`
                          : "var(--border)",
                    }}
                  />
                )}

                <span
                  className={cn(
                    "relative z-10 mt-0.5 grid size-5 shrink-0 place-items-center rounded-full",
                    leg.type === "walk"
                      ? "bg-muted text-muted-foreground"
                      : "ring-card ring-2",
                  )}
                  style={leg.type === "ride" ? { background: leg.color } : undefined}
                >
                  {leg.type === "walk" ? (
                    <Footprints className="size-3" />
                  ) : (
                    <span className="size-1.5 rounded-full bg-white/90" />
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

                      <div className="mt-1.5 space-y-0.5 text-xs leading-relaxed">
                        <p>
                          <span className="text-muted-foreground">Board at </span>
                          <span className="font-semibold">{leg.boardStop.name}</span>
                        </p>
                        <p>
                          <span className="text-muted-foreground">Get off at </span>
                          <span className="font-semibold">{leg.alightStop.name}</span>
                        </p>
                      </div>

                      <div className="text-muted-foreground mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                        <span data-numeric>{fmtMinutes(leg.minutes)} ride</span>
                        <span aria-hidden>·</span>
                        <span data-numeric>{fmtKm(leg.km)}</span>
                        <span aria-hidden>·</span>
                        <span className="text-foreground font-semibold" data-numeric>
                          {formatPeso(leg.fare.regular)}
                        </span>
                        <span data-numeric>({formatPeso(leg.fare.discounted)} disc.)</span>
                      </div>

                      {leg.nextVehicle ? (
                        <div className="border-border bg-card mt-2 flex items-center gap-2 rounded-lg border px-2.5 py-2">
                          <LiveDot />
                          <div className="min-w-0 flex-1 text-xs">
                            <p className="font-semibold">
                              Body {leg.nextVehicle.bodyNumber} arriving in{" "}
                              <span data-numeric>{leg.nextVehicle.etaMinutes} min</span>
                            </p>
                            <div className="text-muted-foreground mt-0.5">
                              <OccupancyPill occupancy={leg.nextVehicle.occupancy} />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="text-muted-foreground mt-1 text-xs" data-numeric>
                          Usual frequency: every ~{headway} min (~{leg.waitMinutes} min wait)
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {hasAnyUnbroadcast && (
        <p className="text-muted-foreground border-border/80 bg-card/70 flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs leading-relaxed">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          <span>
            No live unit is broadcasting on {plan.live ? "one of these routes" : "these routes"} yet —
            wait times are estimated from typical route frequency.
          </span>
        </p>
      )}
    </div>
  );
}
