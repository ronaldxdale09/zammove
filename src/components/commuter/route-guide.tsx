"use client";

/**
 * The route guide — the chosen trip, told as the handful of things you do.
 *
 * Board here, ride this long, get off there; repeated for each jeepney when the
 * trip needs a transfer. Walking legs are folded into the stop they lead to
 * rather than listed as steps of their own. The next jeepney sits at the foot,
 * because "when does it come" is the last question anyone asks before leaving.
 */
import {
  ArrowRightIcon,
  ChevronRightIcon,
  ClockIcon,
  DistanceIcon,
  FareIcon,
  MapIcon,
} from "@/components/icons/animated-icons";
import { LiveDot } from "./bits";
import type { Plan, PlanLeg } from "./itinerary-card";
import { formatPeso } from "@/lib/fare";
import { km as fmtKm } from "@/lib/format";
import { cn } from "@/lib/utils";

type Ride = Extract<PlanLeg, { type: "ride" }>;

function routeNumber(code: string): string {
  return code.replace(/^R/i, "");
}

export function RouteGuide({
  plan,
  fromName,
  toName,
  onSelectVehicle,
  onTrackOnMap,
}: {
  plan: Plan;
  fromName: string;
  toName: string;
  onSelectVehicle?: () => void;
  /** Phone: put the panel down and show this trip on the map. */
  onTrackOnMap?: () => void;
}) {
  const rides = plan.legs.filter((leg): leg is Ride => leg.type === "ride");
  const first = rides[0];
  const totalKm = plan.legs.reduce((sum, leg) => sum + leg.km, 0);
  const next = first?.nextVehicle ?? null;

  return (
    <div className="flex min-h-full flex-col p-5">
      {/* -- which jeepney, from where to where ------------------------------ */}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {rides.length > 0 ? (
          rides.map((ride, i) => (
            <span key={`${ride.routeCode}-${i}`} className="flex items-center gap-1.5">
              {i > 0 && <ChevronRightIcon size={16} className="text-muted-foreground" />}
              <span className="bg-primary text-primary-foreground rounded-lg px-3 py-1.5 text-[1.0625rem] leading-none font-extrabold">
                Route {routeNumber(ride.routeCode)}
              </span>
            </span>
          ))
        ) : (
          <span className="bg-secondary text-secondary-foreground rounded-lg px-3 py-1.5 text-base font-extrabold">
            On foot
          </span>
        )}
      </header>
      <p className="mt-3 flex items-center gap-1.5 text-[1.0625rem] leading-snug font-bold">
        <span className="truncate">{fromName}</span>
        <ArrowRightIcon size={18} className="shrink-0" />
        <span className="truncate">{toName}</span>
      </p>

      {/* -- the three numbers ----------------------------------------------- */}
      <dl className="mt-4 grid grid-cols-3 gap-2">
        <Chip icon={<ClockIcon size={18} />} label="Travel time">
          {Math.round(plan.totalMinutes)} min
        </Chip>
        <Chip icon={<FareIcon size={18} />} label="Fare">
          {formatPeso(plan.fare.regular)}
        </Chip>
        <Chip icon={<DistanceIcon size={18} />} label="Distance">
          ≈ {fmtKm(totalKm)}
        </Chip>
      </dl>

      <hr className="border-border my-5" />

      {/* -- what you do ----------------------------------------------------- */}
      <h2 className="section-title text-[1.5rem]">Route Guide</h2>

      {rides.length === 0 ? (
        <p className="text-muted-foreground mt-3 text-sm">
          It is quicker to walk this one — about {plan.walkMinutes} min.
        </p>
      ) : (
        <ol className="mt-4">
          {rides.map((ride, i) => {
            const last = i === rides.length - 1;
            return (
              <li key={`${ride.routeCode}-${i}`}>
                <Step marker="board" connect>
                  <span className="text-muted-foreground text-sm">
                    {i === 0 ? "Board at" : "Transfer, then board at"}
                  </span>
                  <span className="block font-bold">{ride.boardStop.name}</span>
                  <span className="text-muted-foreground text-sm">
                    (Route {routeNumber(ride.routeCode)} – {ride.routeName.split(/[–-]/)[0].trim()})
                  </span>
                </Step>
                <Step marker="ride" connect>
                  <span className="block font-medium">
                    Ride for {ride.minutes} min
                  </span>
                  <span className="text-muted-foreground text-sm">(≈ {fmtKm(ride.km)})</span>
                </Step>
                <Step marker="alight" connect={!last}>
                  <span className="text-muted-foreground text-sm">Get off at</span>
                  <span className="block font-bold">{ride.alightStop.name}</span>
                </Step>
              </li>
            );
          })}
        </ol>
      )}

      {plan.walkMinutes > 0 && rides.length > 0 && (
        <p className="text-muted-foreground mt-1 text-xs">
          Includes about {plan.walkMinutes} min of walking to and from the stops.
        </p>
      )}

      {/* -- the next one ---------------------------------------------------- */}
      {first && (
        <div className="mt-auto pt-6">
          <button
            type="button"
            onClick={onSelectVehicle}
            disabled={!next || !onSelectVehicle}
            className="group from-maroon-soft to-gold-soft/70 focus-visible:ring-ring flex w-full items-center gap-4 rounded-2xl bg-gradient-to-r px-4 py-4 text-left transition-shadow hover:shadow-(--shadow-card) focus-visible:ring-2 focus-visible:outline-none disabled:cursor-default"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size brand illustration */}
            <img
              src="/brand/jeepney-front.png"
              alt=""
              aria-hidden
              className="jeepney-mark size-16 shrink-0 object-contain"
            />
            <span className="min-w-0 flex-1">
              <span className="block text-[1.0625rem] font-bold">Next Jeepney</span>
              <span className="block text-[1.75rem] leading-tight font-extrabold" data-numeric>
                {next ? `≈ ${Math.max(1, Math.round(next.etaMinutes))} min` : first.headwayMin ? `every ${first.headwayMin} min` : "—"}
              </span>
              {next && (
                <span className="text-muted-foreground block truncate text-xs">
                  Body {next.bodyNumber} · {next.plateNumber}
                </span>
              )}
            </span>
            <span className="flex shrink-0 items-center gap-2">
              {next ? (
                <span className="bg-card rounded-full px-2.5 py-1">
                  <LiveDot label="Live" />
                </span>
              ) : (
                <span className="text-muted-foreground bg-card rounded-full px-2.5 py-1 text-xs font-semibold">
                  Usual
                </span>
              )}
              {next && onSelectVehicle && <ChevronRightIcon size={20} />}
            </span>
          </button>
        </div>
      )}

      {onTrackOnMap && (
        <button
          type="button"
          onClick={onTrackOnMap}
          className="group border-primary/70 text-primary hover:bg-maroon-soft focus-visible:ring-ring mt-4 flex h-13 w-full items-center justify-center gap-3 rounded-xl border-[1.5px] text-base font-bold transition-colors focus-visible:ring-2 focus-visible:outline-none"
        >
          <MapIcon size={22} />
          Track on Map
        </button>
      )}
    </div>
  );
}

function Chip({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="group border-border bg-card flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 shadow-xs">
      <dt className="text-primary shrink-0">
        {icon}
        <span className="sr-only">{label}</span>
      </dt>
      <dd className="text-[0.9375rem] font-semibold whitespace-nowrap" data-numeric>
        {children}
      </dd>
    </div>
  );
}

function Step({
  marker,
  connect,
  children,
}: {
  marker: "board" | "ride" | "alight";
  connect: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-4">
      <div className="flex w-5 shrink-0 flex-col items-center pt-1" aria-hidden>
        <span
          className={cn(
            "size-4.5 shrink-0 rounded-full",
            marker === "board" && "border-pin-origin border-[3px]",
            marker === "ride" && "bg-primary",
            marker === "alight" && "border-pin-destination border-[3px]",
          )}
        />
        {connect && <span className="bg-border my-1 w-0.5 flex-1" />}
      </div>
      <div className="min-w-0 pb-4 leading-snug">{children}</div>
    </div>
  );
}
