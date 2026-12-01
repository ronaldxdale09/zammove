"use client";

/**
 * Driver mode.
 *
 * Start Route → the phone broadcasts its GPS → End Route. That is the whole
 * contract, because a driver is working: the screen has to be readable at a
 * glance, the targets have to be large, and nothing may need two hands.
 *
 * No special hardware — the driver's own phone is the tracker.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Play, Square, SatelliteDish } from "lucide-react";
import { CommunityIcon as Users } from "@/components/icons/animated-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ZamMap, FollowPoint } from "@/components/map/zam-map";
import { ItineraryLine } from "@/components/map/route-lines";
import { PointMarker } from "@/components/map/stop-markers";
import { VintaEdge } from "@/components/brand/vinta";
import { RouteBadge, LiveDot, Stat } from "@/components/commuter/bits";
import { useAuth } from "@/lib/auth-client";
import { minutes as fmtMinutes } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import type { LngLat } from "@/lib/geo";
import { cn } from "@/lib/utils";

/** How often a fix goes to the server while in service. */
const PING_INTERVAL_MS = 4_000;

export default function DrivePage() {
  const { user, token, status } = useAuth();

  if (status === "loading") {
    return <Centered>Checking your session…</Centered>;
  }
  if (!user) {
    return (
      <Centered>
        <p className="mb-4">Driver mode needs a driver account.</p>
        <Button asChild>
          <Link href="/sign-in?next=/drive">Sign in</Link>
        </Button>
      </Centered>
    );
  }
  if (user.role !== "driver" && user.role !== "admin") {
    return (
      <Centered>
        <p className="mb-4">
          This account rides rather than drives. Ask the city transport office to
          switch it to a driver account.
        </p>
        <Button asChild variant="outline">
          <Link href="/">Back to ZamMove</Link>
        </Button>
      </Centered>
    );
  }

  return <DriverConsole token={token!} />;
}

function DriverConsole({ token }: { token: string }) {
  const vehicles = useQuery(api.tracking.myVehicles, { token });
  const active = useQuery(api.tracking.myActiveTrip, { token });
  const routes = useQuery(api.network.listRoutes, {});

  const registerVehicle = useMutation(api.tracking.registerVehicle);
  const startTrip = useMutation(api.tracking.startTrip);
  const endTrip = useMutation(api.tracking.endTrip);
  const ping = useMutation(api.tracking.ping);
  const setOccupancy = useMutation(api.tracking.setOccupancy);
  const countBoarding = useMutation(api.tracking.countBoarding);

  const [position, setPosition] = useState<GeolocationPosition | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  // Derived, not stored: whether the device can locate at all never changes.
  const hasGeolocation = typeof navigator !== "undefined" && "geolocation" in navigator;
  const [direction, setDirection] = useState<"outbound" | "inbound">("outbound");
  const [vehicleId, setVehicleId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const lastPing = useRef(0);
  const now = useNow(15_000);
  const inService = !!active?.trip;

  /* -- Keep screen awake while broadcasting so mobile browsers don't pause GPS -- */
  useEffect(() => {
    if (!inService || typeof navigator === "undefined" || !("wakeLock" in navigator)) {
      return;
    }
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquire = async () => {
      try {
        sentinel = await navigator.wakeLock.request("screen");
        if (cancelled) await sentinel.release();
      } catch {
        /* Battery saver or unsupported context — fall back silently. */
      }
    };

    void acquire();
    const onVisibility = () => {
      if (document.visibilityState === "visible" && !cancelled) void acquire();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      void sentinel?.release();
    };
  }, [inService]);

  /* Auto-dismiss the end-route confirmation if the driver leaves it alone. */
  useEffect(() => {
    if (!confirmEnd) return;
    const timer = setTimeout(() => setConfirmEnd(false), 5000);
    return () => clearTimeout(timer);
  }, [confirmEnd]);

  /* -- GPS ---------------------------------------------------------------- */
  useEffect(() => {
    if (!hasGeolocation) return;
    const watch = navigator.geolocation.watchPosition(
      (fix) => {
        setPosition(fix);
        setGpsError(null);
      },
      (error) =>
        setGpsError(
          error.code === error.PERMISSION_DENIED
            ? "Location is blocked. Allow it in your browser settings to broadcast."
            : "Waiting for a GPS fix…",
        ),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15_000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [hasGeolocation]);

  /* -- broadcast ---------------------------------------------------------- */
  useEffect(() => {
    if (!active?.trip || !position) return;
    const now = Date.now();
    if (now - lastPing.current < PING_INTERVAL_MS) return;
    lastPing.current = now;

    void ping({
      token,
      tripId: active.trip._id,
      lat: position.coords.latitude,
      lon: position.coords.longitude,
      heading: position.coords.heading ?? undefined,
      speedKph:
        position.coords.speed != null ? Math.max(0, position.coords.speed * 3.6) : undefined,
    }).catch(() => {
      /* A dropped fix is normal on the road; the next one will land. */
    });
  }, [active, position, ping, token]);

  const currentPoint: LngLat | null = useMemo(
    () =>
      position ? [position.coords.longitude, position.coords.latitude] : null,
    [position],
  );

  const start = useCallback(async () => {
    if (!currentPoint) {
      toast.error("Wait for a GPS fix before starting.");
      return;
    }
    const chosen = vehicleId || vehicles?.[0]?._id;
    if (!chosen) return;
    setBusy(true);
    try {
      await startTrip({
        token,
        vehicleId: chosen as Id<"vehicles">,
        direction,
        lat: currentPoint[1],
        lon: currentPoint[0],
      });
      toast.success("You're on the map. Commuters can see you now.");
    } catch (error) {
      toast.error((error as Error).message.replace(/^\[.*?\]\s*/, ""));
    } finally {
      setBusy(false);
    }
  }, [currentPoint, vehicleId, vehicles, startTrip, token, direction]);

  const stop = async () => {
    if (!active?.trip) return;
    setBusy(true);
    try {
      await endTrip({ token, tripId: active.trip._id });
      setConfirmEnd(false);
      toast.success("Trip ended. You're off the map.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-background text-foreground flex h-dvh flex-col overflow-hidden">
      <VintaEdge />

      <header className="border-border flex items-center gap-3 border-b px-4 py-3">
        <Link href="/" aria-label="Back to ZamMove" className="text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="eyebrow text-muted-foreground">Modo de chofer</p>
          <h1 className="display-wide text-lg leading-none">Driver mode</h1>
        </div>
        {inService && <LiveDot label="On air" />}
      </header>

      {/* -- map ------------------------------------------------------------ */}
      <div className="relative h-[38dvh] shrink-0">
        <ZamMap controls={false}>
          {active?.route && (
            <ItineraryLine
              id="driver-route"
              coordinates={active.route.geometry as LngLat[]}
              color={active.route.color}
            />
          )}
          {currentPoint && (
            <PointMarker lat={currentPoint[1]} lon={currentPoint[0]} variant="origin" />
          )}
          <FollowPoint point={currentPoint} enabled={inService} />
        </ZamMap>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-safe">
        {(gpsError || !hasGeolocation) && (
          <p className="border-border text-muted-foreground bg-card mb-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs">
            <SatelliteDish className="size-3.5 shrink-0" />{" "}
            {hasGeolocation ? gpsError : "This device has no location services."}
          </p>
        )}

        {inService && active ? (
          /* -- in service --------------------------------------------------- */
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <RouteBadge
                code={active.route.code}
                color={active.route.color}
                size="lg"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{active.route.name}</p>
                <p className="text-muted-foreground text-xs">
                  Body {active.vehicle?.bodyNumber} ·{" "}
                  {active.trip.direction === "outbound" ? "Outbound" : "Inbound"}
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-3 gap-3">
              <Stat
                label="In service"
                value={fmtMinutes((now - active.trip.startedAt) / 60000)}
              />
              <Stat
                label="Speed"
                value={`${Math.round(position?.coords.speed ? position.coords.speed * 3.6 : 0)} km/h`}
              />
              <Stat label="Boarded" value={active.trip.passengers} />
            </dl>

            <div>
              <p className="eyebrow text-muted-foreground mb-2">How full are you?</p>
              <div className="grid grid-cols-3 gap-2">
                {(["seats", "standing", "full"] as const).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() =>
                      setOccupancy({ token, tripId: active.trip._id, occupancy: level })
                    }
                    aria-pressed={active.position?.occupancy === level}
                    className={cn(
                      "rounded-xl border px-2 py-3 text-xs font-semibold capitalize transition-colors",
                      active.position?.occupancy === level
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-muted-foreground hover:border-foreground/30",
                    )}
                  >
                    {level === "seats" ? "Seats free" : level === "standing" ? "Standing" : "Full"}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="eyebrow text-muted-foreground mb-2">Passengers boarding</p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  className="h-14 flex-1 text-lg"
                  onClick={() => countBoarding({ token, tripId: active.trip._id, delta: -1 })}
                >
                  −1
                </Button>
                <span className="display-wide grid h-14 w-20 place-items-center text-2xl" data-numeric>
                  {active.trip.passengers}
                </span>
                <Button
                  variant="outline"
                  className="h-14 flex-1 text-lg"
                  onClick={() => countBoarding({ token, tripId: active.trip._id, delta: 1 })}
                >
                  <Users className="size-4" /> +1
                </Button>
              </div>
            </div>

            {confirmEnd ? (
              <div className="border-destructive/40 bg-destructive/10 space-y-2.5 rounded-xl border p-3">
                <p className="text-destructive text-center text-xs font-semibold">
                  Stop broadcasting your GPS to commuters?
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-12 flex-1 rounded-xl"
                    disabled={busy}
                    onClick={() => setConfirmEnd(false)}
                  >
                    Keep driving
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    className="h-12 flex-1 rounded-xl font-semibold"
                    disabled={busy}
                    onClick={stop}
                  >
                    {busy ? <Loader2 className="size-4 animate-spin" /> : <Square className="size-4" />}
                    Confirm end
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                variant="destructive"
                className="h-16 w-full rounded-xl text-base font-semibold"
                disabled={busy}
                onClick={() => setConfirmEnd(true)}
              >
                <Square className="size-5" />
                End route
              </Button>
            )}
          </div>
        ) : vehicles && vehicles.length > 0 ? (
          /* -- ready to start ----------------------------------------------- */
          <div className="space-y-4">
            <div>
              <Label className="eyebrow text-muted-foreground mb-1.5 block">Your unit</Label>
              <Select value={vehicleId || vehicles[0]._id} onValueChange={setVehicleId}>
                <SelectTrigger className="border-input bg-card h-12 w-full rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {vehicles.map((vehicle) => (
                    <SelectItem key={vehicle._id} value={vehicle._id}>
                      {vehicle.routeCode} · Body {vehicle.bodyNumber} ({vehicle.plateNumber})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="eyebrow text-muted-foreground mb-1.5 block">Direction</Label>
              <div className="grid grid-cols-2 gap-2">
                {(["outbound", "inbound"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setDirection(option)}
                    aria-pressed={direction === option}
                    className={cn(
                      "rounded-xl border px-3 py-3 text-sm font-semibold transition-colors",
                      direction === option
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-muted-foreground hover:border-foreground/30",
                    )}
                  >
                    {option === "outbound" ? "Out of city proper" : "Back to city proper"}
                  </button>
                ))}
              </div>
            </div>

            <Button
              className="h-16 w-full rounded-xl text-base font-semibold"
              disabled={busy || !currentPoint}
              onClick={start}
            >
              {busy ? <Loader2 className="size-5 animate-spin" /> : <Play className="size-5" />}
              Start route
            </Button>
            <p className="text-muted-foreground text-center text-xs leading-relaxed">
              Your location is shared only while a route is running, and only as a
              vehicle position — never as a person.
            </p>
          </div>
        ) : (
          <RegisterVehicle
            routes={routes ?? []}
            onRegister={async (input) => {
              await registerVehicle({ token, ...input });
              toast.success("Unit registered. You can start your route.");
            }}
          />
        )}
      </div>
    </div>
  );
}

function RegisterVehicle({
  routes,
  onRegister,
}: {
  routes: { code: string; name: string }[];
  onRegister: (input: {
    routeCode: string;
    bodyNumber: string;
    plateNumber: string;
  }) => Promise<void>;
}) {
  const [routeCode, setRouteCode] = useState("");
  const [bodyNumber, setBodyNumber] = useState("");
  const [plateNumber, setPlateNumber] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await onRegister({ routeCode, bodyNumber, plateNumber });
    } catch (error) {
      toast.error((error as Error).message.replace(/^\[.*?\]\s*/, ""));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h2 className="display-wide text-lg">Register your jeepney</h2>
        <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
          One time only. Commuters identify you by the body number painted on
          your unit.
        </p>
      </div>

      <div>
        <Label className="eyebrow text-muted-foreground mb-1.5 block">Route</Label>
        <Select value={routeCode} onValueChange={setRouteCode}>
          <SelectTrigger className="border-input bg-card h-12 w-full rounded-xl">
            <SelectValue placeholder="Which route do you serve?" />
          </SelectTrigger>
          <SelectContent>
            {routes.map((route) => (
              <SelectItem key={route.code} value={route.code}>
                {route.code} · {route.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="body" className="eyebrow text-muted-foreground mb-1.5 block">
            Body number
          </Label>
          <Input
            id="body"
            value={bodyNumber}
            onChange={(e) => setBodyNumber(e.target.value)}
            required
            className="border-input bg-card h-12 rounded-xl"
          />
        </div>
        <div>
          <Label htmlFor="plate" className="eyebrow text-muted-foreground mb-1.5 block">
            Plate
          </Label>
          <Input
            id="plate"
            value={plateNumber}
            onChange={(e) => setPlateNumber(e.target.value)}
            required
            className="border-input bg-card h-12 rounded-xl uppercase"
          />
        </div>
      </div>

      <Button
        type="submit"
        disabled={busy || !routeCode}
        className="h-14 w-full rounded-xl text-base"
      >
        {busy && <Loader2 className="size-4 animate-spin" />} Register unit
      </Button>
    </form>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-background text-foreground grid h-dvh place-items-center px-8 text-center">
      <div className="max-w-xs text-sm leading-relaxed">{children}</div>
    </div>
  );
}
