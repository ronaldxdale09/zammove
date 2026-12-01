"use client";

/**
 * "Where do I ride?"
 *
 * Two fields and an immediate answer. Selecting both origin and destination
 * plans automatically, collapses header clutter, and expands step-by-step
 * directions inline inside the chosen itinerary so commuters never have to
 * hunt below the fold.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import Image from "next/image";
import { EventLabel } from "@/components/brand/event-label";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ChatIcon,
  ChevronRightIcon,
  JeepneyIcon,
  MapIcon,
  PinIcon,
  RoutesIcon,
  SearchIcon,
  SwapIcon,
} from "@/components/icons/animated-icons";
import { RouteGuide } from "@/components/commuter/route-guide";
import {
  DetailPortal,
  useDetailColumn,
  usePhone,
} from "@/components/shell/detail-slot";
import { scrollPanelToTop } from "@/components/shell/sheet-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { PlaceSearch, type Place } from "@/components/commuter/place-search";
import {
  ItineraryCard,
  type Plan,
  type PlanLeg,
} from "@/components/commuter/itinerary-card";
import { EmptyState, LiveDot } from "@/components/commuter/bits";
import { useMapScene, type ScenePlace } from "@/components/shell/scene";
import type { LngLat } from "@/lib/geo";
import { cn } from "@/lib/utils";

export default function RidePage() {
  const [from, setFrom] = useState<Place | null>(null);
  const [to, setTo] = useState<Place | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);

  const { setScene, resetScene, focus, setSheetHeight, setHeader } =
    useMapScene();
  const detailColumn = useDetailColumn();
  const phone = usePhone();
  /** Phone only: the chosen trip opened as its own Route Details screen. */
  const [detailOpen, setDetailOpen] = useState(false);
  const fromWrap = useRef<HTMLDivElement>(null);
  const toWrap = useRef<HTMLDivElement>(null);
  const recordSearch = useMutation(api.trips.recordSearch);
  const lastLoggedKey = useRef<string | null>(null);

  const hasTrip = !!from && !!to;

  const result = useQuery(
    api.planner.plan,
    hasTrip
      ? {
          fromLat: from.lat,
          fromLon: from.lon,
          fromName: from.name,
          toLat: to.lat,
          toLon: to.lon,
          toName: to.name,
        }
      : "skip",
  );

  const plans = useMemo(() => (result?.itineraries ?? []) as Plan[], [result]);
  /* Derived, not stored: a stale choice from a previous search falls back to
     the best plan without needing an effect to clear it. */
  const selected = plans.find((p) => p.id === chosen) ?? plans[0] ?? null;

  /* Log each unique search once, including trips we couldn't serve. */
  useEffect(() => {
    if (!hasTrip || !result) return;
    const key = `${from.lat.toFixed(5)},${from.lon.toFixed(5)}->${to.lat.toFixed(5)},${to.lon.toFixed(5)}`;
    if (lastLoggedKey.current === key) return;
    lastLoggedKey.current = key;
    void recordSearch({
      fromName: from.name,
      toName: to.name,
      fromLat: from.lat,
      fromLon: from.lon,
      toLat: to.lat,
      toLon: to.lon,
      suggestedRoutes: result.itineraries[0]?.routeCodes ?? [],
    });
  }, [hasTrip, from, to, result, recordSearch]);

  /* Paint the chosen itinerary (including transfer points & route badges) onto the map. */
  useEffect(() => {
    if (!hasTrip || !selected) return;

    const legs = selected.legs.map((leg, i) => ({
      id: `leg-${i}`,
      path: leg.path as LngLat[],
      color: leg.type === "ride" ? leg.color : "#6f6265",
      walking: leg.type === "walk",
      routeCode: leg.type === "ride" ? leg.routeCode : undefined,
    }));

    const rides = selected.legs.filter(
      (leg): leg is Extract<PlanLeg, { type: "ride" }> => leg.type === "ride",
    );
    const transfers: ScenePlace[] = rides.slice(1).map((ride) => ({
      lat: ride.boardStop.lat,
      lon: ride.boardStop.lon,
      name: ride.boardStop.name,
    }));

    setScene({
      legs,
      dimRoutes: true,
      highlightRoutes: selected.routeCodes,
      origin: { lat: from.lat, lon: from.lon, name: from.name },
      destination: { lat: to.lat, lon: to.lon, name: to.name },
      transfers,
      stopFilter: selected.routeCodes,
    });
    focus(legs.flatMap((leg) => leg.path));
  }, [hasTrip, from, to, selected, setScene, focus]);

  useEffect(() => {
    if (!hasTrip) {
      lastLoggedKey.current = null;
      resetScene();
    }
  }, [hasTrip, resetScene]);

  // Leaving Home takes the planned trip's pins off the shared map with it.
  useEffect(() => () => resetScene(), [resetScene]);

  const loading = hasTrip && result === undefined;

  const swap = () => {
    setFrom(to);
    setTo(from);
    setChosen(null);
  };

  const reset = () => {
    setFrom(null);
    setTo(null);
    setChosen(null);
    setDetailOpen(false);
  };

  /* Planning runs as soon as both ends are set; the button takes you to
     whichever end is still missing. */
  const findRoute = () => {
    const target = !from ? fromWrap.current : !to ? toWrap.current : null;
    target?.querySelector("input")?.focus();
  };

  /* -- phone: the chosen trip as its own Route Details screen ----------- */
  const showDetail = phone && detailOpen && hasTrip && !!selected;

  useEffect(() => {
    if (!showDetail) return;
    setHeader({
      title: "Route Details",
      onBack: () => {
        setDetailOpen(false);
        setSheetHeight("page");
        requestAnimationFrame(scrollPanelToTop);
      },
    });
    return () => setHeader(null);
  }, [showDetail, setHeader, setSheetHeight]);

  const trackOnMap = () => {
    if (!selected) return;
    setSheetHeight("half");
    scrollPanelToTop();
    // Frame the trip once the sheet has settled, so it lands above it.
    const coords = selected.legs.flatMap((leg) => leg.path as LngLat[]);
    window.setTimeout(() => focus(coords), 340);
  };

  if (showDetail && selected && from && to) {
    return (
      <div className="pb-4">
        <RouteGuide
          plan={selected}
          fromName={from.name}
          toName={to.name}
          onTrackOnMap={trackOnMap}
        />
      </div>
    );
  }

  return (
    <div
      className={cn("flex min-h-full flex-col px-4 md:px-6", hasTrip && "pb-6")}
    >
      <EventLabel className="mt-4 self-center md:mt-5" />
      <header
        className={cn(
          "flex items-center justify-between gap-2 transition-all",
          hasTrip ? "pt-3 pb-3" : "pt-4 pb-4 md:pb-5",
        )}
      >
        <div className="group flex min-w-0 items-center gap-3">
          <RoutesIcon
            size={hasTrip ? 26 : 34}
            strokeWidth={2.2}
            className="text-primary shrink-0 max-md:hidden"
          />
          <div className="min-w-0">
            <h1
              className={cn(
                "section-title",
                hasTrip ? "text-xl" : "text-[1.75rem] md:text-[2rem]",
              )}
            >
              Plan Your Trip
            </h1>
            {!hasTrip && (
              <p className="text-muted-foreground mt-1 text-sm">
                Donde tu anda? Where are you headed?
              </p>
            )}
          </div>
        </div>

        {hasTrip ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={reset}
            className="text-muted-foreground hover:text-primary h-8 px-2 text-xs"
          >
            <RotateCcw className="size-3.5" /> Clear
          </Button>
        ) : null}
      </header>

      {/* -- From / To: two raised cards, the swap sitting on their seam ------ */}
      <div className="relative space-y-2.5">
        <div
          ref={fromWrap}
          className="bg-card border-border focus-within:border-primary/40 focus-within:ring-primary/10 flex items-center gap-3 rounded-2xl border py-3 pr-2 pl-4 shadow-(--shadow-card) transition focus-within:ring-4"
        >
          <PinIcon
            size={24}
            strokeWidth={2.2}
            className="text-pin-origin shrink-0"
          />
          <div className="min-w-0 flex-1">
            <span className="text-muted-foreground block text-[0.8125rem] leading-none font-medium">
              From
            </span>
            <PlaceSearch
              label="From"
              tone="origin"
              embedded
              allowLocation
              value={from}
              onChange={(place) => {
                setFrom(place);
                setChosen(null);
              }}
              placeholder="KCC Mall, Tetuan…"
            />
          </div>
        </div>

        <div
          ref={toWrap}
          className="bg-card border-border focus-within:border-primary/40 focus-within:ring-primary/10 flex items-center gap-3 rounded-2xl border py-3 pr-2 pl-4 shadow-(--shadow-card) transition focus-within:ring-4"
        >
          <PinIcon
            size={24}
            strokeWidth={2.2}
            className="text-pin-destination shrink-0"
          />
          <div className="min-w-0 flex-1 pr-10">
            <span className="text-muted-foreground block text-[0.8125rem] leading-none font-medium">
              To
            </span>
            <PlaceSearch
              label="To"
              tone="destination"
              embedded
              allowLocation={false}
              value={to}
              onChange={(place) => {
                setTo(place);
                setChosen(null);
              }}
              placeholder="Pasonanca, WMSU…"
            />
          </div>
        </div>

        <button
          type="button"
          aria-label="Swap origin and destination"
          title="Swap origin and destination"
          onClick={swap}
          disabled={!from && !to}
          className="group bg-card border-border text-primary hover:bg-maroon-soft focus-visible:ring-ring absolute top-1/2 right-4 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full border shadow-(--shadow-card) transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60"
        >
          <SwapIcon size={20} strokeWidth={2.4} />
        </button>
      </div>

      {!hasTrip && (
        <button
          type="button"
          onClick={findRoute}
          className="group bg-primary text-primary-foreground hover:bg-maroon-deep focus-visible:ring-ring mt-4 flex h-14 w-full items-center justify-center gap-3 rounded-xl text-lg font-bold shadow-[0_8px_20px_-10px_rgb(92_15_35/0.7)] transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none dark:hover:bg-primary/85"
        >
          <SearchIcon size={22} strokeWidth={2.4} />
          Find Jeepney Route
        </button>
      )}

      {/* -- results ------------------------------------------------------ */}
      {hasTrip && (
        <section className="mt-5" aria-live="polite">
          {loading && (
            <div className="space-y-2.5" aria-label="Finding routes">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-36 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
          )}

          {result?.note && (
            <EmptyState title="No jeepney goes there yet">
              {result.note}
            </EmptyState>
          )}

          {plans.length > 0 && (
            <>
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="section-title text-lg">
                  {plans.length} {plans.length === 1 ? "way" : "ways"} to get
                  there
                </h2>
                {plans.some((p) => p.live) && <LiveDot label="Live arrivals" />}
              </div>

              <div className="space-y-2.5">
                {plans.map((plan, i) => {
                  const isSelected = plan.id === selected?.id;
                  return (
                    <ItineraryCard
                      key={plan.id}
                      plan={plan}
                      rank={i}
                      selected={isSelected}
                      // With the route guide beside the map, the list only
                      // has to say which one is chosen.
                      expanded={isSelected && !detailColumn && !phone}
                      onSelect={() => {
                        setChosen(plan.id);
                        if (phone) {
                          setDetailOpen(true);
                          requestAnimationFrame(scrollPanelToTop);
                        }
                      }}
                    />
                  );
                })}
              </div>
            </>
          )}

          {selected && from && to && (
            <DetailPortal>
              <RouteGuide
                plan={selected}
                fromName={from.name}
                toName={to.name}
              />
            </DetailPortal>
          )}
        </section>
      )}

      {/* -- idle: quick access ------------------------------------------- */}
      {!hasTrip && (
        <>
          <hr className="border-border my-6" />
          <section>
            <h2 className="section-title text-[1.5rem]">Quick Access</h2>
            <ul className="mt-3 grid grid-cols-3 gap-2.5 md:grid-cols-1">
              <QuickLink
                href="/map"
                icon={<MapIcon size={26} strokeWidth={1.9} />}
              >
                View Map
              </QuickLink>
              <QuickLink
                href="/routes"
                icon={<JeepneyIcon size={26} strokeWidth={1.9} />}
              >
                All Routes
              </QuickLink>
              <QuickLink
                href="/assistant"
                icon={<ChatIcon size={26} strokeWidth={1.9} />}
              >
                Ask Assistant
              </QuickLink>
            </ul>
            <p className="mt-4 flex items-center justify-center gap-1.5 text-[0.6875rem] font-semibold tracking-[0.18em] uppercase">
              <span className="text-muted-foreground">By :</span>
              <span className="text-primary font-extrabold">Team Aetherio</span>
            </p>
          </section>

          {/* The city the network serves — a landmark, not a stock map. */}
          {/* Painted into the foot of the sidebar: it runs edge to edge and
              sits on the bottom, so the panel ends in the city rather than in
              a card. Its cream ground is the panel's own colour. */}
          <div data-bleed className="relative -mx-4 mt-auto shrink-0 md:-mx-6">
            <figure className="pointer-events-none relative aspect-[5/4] opacity-20 select-none">
              <Image
                src="/brand/city-hall-banner.png"
                alt="Illustration of Zamboanga City Hall's stone tower and red-tiled roof"
                fill
                sizes="(min-width: 768px) 25rem, 100vw"
                className="object-cover object-[18%_100%]"
              />
            </figure>
          </div>
        </>
      )}
    </div>
  );
}

function QuickLink({
  href,
  icon,
  children,
  onNavigate,
}: {
  href: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  onNavigate?: () => void;
}) {
  return (
    <li>
      <Link
        href={href}
        onClick={onNavigate}
        className={cn(
          "group bg-secondary/80 hover:bg-maroon-soft focus-visible:ring-ring flex items-center rounded-xl font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none",
          // Phone: a square tile, icon over label. Desktop: a row with a chevron.
          "max-md:bg-card max-md:border-border h-[5.5rem] flex-col justify-center gap-2 px-2 text-center text-[0.8125rem] max-md:border max-md:shadow-(--shadow-card)",
          "md:h-14 md:flex-row md:justify-start md:gap-4 md:px-5 md:text-left md:text-[1.0625rem]",
        )}
      >
        <span className="text-primary shrink-0">{icon}</span>
        <span className="md:flex-1">{children}</span>
        <ChevronRightIcon
          size={20}
          className="text-foreground/70 hidden md:block"
        />
      </Link>
    </li>
  );
}
