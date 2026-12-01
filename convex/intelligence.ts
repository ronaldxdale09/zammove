/**
 * Mobility intelligence.
 *
 * Everything the assistant can say about waiting times, demand and service
 * levels is computed here, from ZamMove's own observations. The model is only
 * ever allowed to phrase these numbers — never to produce them.
 *
 * The estimates are deliberately explicit about what they rest on: a prediction
 * backed by a jeepney that is broadcasting right now is a different claim from
 * one backed by last Tuesday's averages, and a commuter deciding whether to
 * wait deserves to know which they have.
 */
import { v } from "convex/values";
import { query, type QueryCtx } from "./_generated/server";
import { cumulativeKm, projectOnPath, type LngLat } from "../src/lib/geo";
import type { Doc } from "./_generated/dataModel";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Zamboanga is UTC+8; the server is not. */
const CITY_OFFSET_MS = 8 * HOUR;

/** Which hour of which day it is in Zamboanga, for time-of-day patterns. */
function cityClock(at: number): { hour: number; weekday: number } {
  const local = new Date(at + CITY_OFFSET_MS);
  return { hour: local.getUTCHours(), weekday: local.getUTCDay() };
}

/** Rush hours are not a guess; they are when the searches actually arrive. */
function isPeak(hour: number): boolean {
  return (hour >= 6 && hour <= 9) || (hour >= 16 && hour <= 19);
}

/* ------------------------------------------------------- predictive ETA -- */

export type ArrivalPrediction = {
  routeCode: string;
  routeName: string;
  color: string;
  minutes: number;
  /** How far off the estimate could reasonably be, in minutes. */
  spread: number;
  basis: "live" | "live-and-history" | "history" | "timetable";
  vehicle: { bodyNumber: string; plateNumber: string; occupancy: string } | null;
  distanceKm: number;
  note: string;
};

/**
 * When the next jeepney reaches a stop.
 *
 * Blends the approaching vehicle's own speed with what this route has actually
 * managed at this hour of the week. A 2 km gap at 07:00 is not a 2 km gap at
 * 14:00, and the history is what knows the difference.
 */
export const predictArrival = query({
  args: { stopId: v.id("stops"), routeCode: v.optional(v.string()) },
  handler: async (ctx, { stopId, routeCode }): Promise<ArrivalPrediction[]> => {
    const stop = await ctx.db.get(stopId);
    if (!stop) return [];

    const codes = routeCode ? [routeCode] : stop.routeCodes;
    const now = Date.now();
    const { hour, weekday } = cityClock(now);

    const [routes, positions, vehicles] = await Promise.all([
      ctx.db.query("routes").collect(),
      ctx.db.query("livePositions").collect(),
      ctx.db.query("vehicles").collect(),
    ]);
    const vehicleById = new Map(vehicles.map((x) => [x._id, x]));

    const out: ArrivalPrediction[] = [];

    for (const code of codes) {
      const route = routes.find((r) => r.code === code);
      if (!route) continue;

      const geometry = route.geometry as LngLat[];
      const cumulative = cumulativeKm(geometry);
      const total = cumulative[cumulative.length - 1];
      const stopAlong = projectOnPath(geometry, [stop.lon, stop.lat], cumulative).alongKm;

      const timetableKph =
        route.rideMinutes > 0 ? (route.distanceKm / route.rideMinutes) * 60 : 16;
      const historical = await historicalSpeed(ctx, code, hour, weekday);

      // The nearest unit that has yet to reach this stop, in either direction.
      const approaching = positions
        .filter((p) => p.routeCode === code)
        .map((p) => {
          const target = p.direction === "outbound" ? stopAlong : total - stopAlong;
          const at = p.direction === "outbound" ? p.progressKm : total - p.progressKm;
          return { p, gapKm: target - at };
        })
        .filter((x) => x.gapKm > -0.1)
        .sort((a, b) => a.gapKm - b.gapKm)[0];

      if (approaching) {
        const liveKph = approaching.p.speedKph;
        // A stopped jeepney is loading, not broken down — its own instantaneous
        // speed says little about how long the rest of the trip will take.
        const usableLive = liveKph > 5 ? liveKph : null;
        const kph =
          usableLive && historical
            ? usableLive * 0.6 + historical.kph * 0.4
            : (usableLive ?? historical?.kph ?? timetableKph);

        const minutes = Math.max(1, Math.round((Math.max(0, approaching.gapKm) / kph) * 60));
        const basis =
          usableLive && historical ? "live-and-history" : usableLive ? "live" : "history";
        const vehicle = vehicleById.get(approaching.p.vehicleId);

        out.push({
          routeCode: code,
          routeName: route.name,
          color: route.color,
          minutes,
          // Confidence narrows when the route has a track record here.
          spread: Math.max(1, Math.round(minutes * (historical ? 0.2 : 0.35))),
          basis,
          vehicle: vehicle
            ? {
                bodyNumber: vehicle.bodyNumber,
                plateNumber: vehicle.plateNumber,
                occupancy: approaching.p.occupancy,
              }
            : null,
          distanceKm: Number(Math.max(0, approaching.gapKm).toFixed(2)),
          note:
            basis === "live-and-history"
              ? `Body ${vehicle?.bodyNumber ?? "—"} is ${approaching.gapKm.toFixed(1)} km away, moving at ${Math.round(liveKph)} km/h. This route averages ${Math.round(historical!.kph)} km/h around ${hour}:00.`
              : basis === "live"
                ? `Body ${vehicle?.bodyNumber ?? "—"} is ${approaching.gapKm.toFixed(1)} km away.`
                : `A unit is ${approaching.gapKm.toFixed(1)} km away but stopped; estimate uses this route's usual pace.`,
        });
        continue;
      }

      // Nothing broadcasting: fall back to how often this route runs.
      const headway = route.headwayMin;
      out.push({
        routeCode: code,
        routeName: route.name,
        color: route.color,
        minutes: Math.round(headway / 2 + 1),
        spread: Math.round(headway / 2),
        basis: "timetable",
        vehicle: null,
        distanceKm: 0,
        note: `No unit on ${code} is broadcasting. It normally runs about every ${headway} min.`,
      });
    }

    return out.sort((a, b) => a.minutes - b.minutes);
  },
});

/** What this route has actually managed at this hour, from its own track log. */
async function historicalSpeed(
  ctx: QueryCtx,
  routeCode: string,
  hour: number,
  weekday: number,
): Promise<{ kph: number; samples: number } | null> {
  const since = Date.now() - 28 * DAY;
  const pings: Doc<"pings">[] = await ctx.db
    .query("pings")
    .withIndex("by_route_at", (q) => q.eq("routeCode", routeCode).gt("at", since))
    .collect();

  const weekend = weekday === 0 || weekday === 6;
  const matching = pings.filter((p) => {
    const c = cityClock(p.at);
    const sameKindOfDay = (c.weekday === 0 || c.weekday === 6) === weekend;
    return sameKindOfDay && Math.abs(c.hour - hour) <= 1 && p.speedKph > 3;
  });

  // Too few observations is worse than none: it invites false precision.
  if (matching.length < 8) return null;
  const kph = matching.reduce((sum, p) => sum + p.speedKph, 0) / matching.length;
  return { kph, samples: matching.length };
}

/* ---------------------------------------------------- demand prediction -- */

/**
 * When people ask to travel, and from where.
 *
 * Built from the trips commuters asked ZamMove to plan — including the ones it
 * could not serve, which are the more interesting half.
 */
export const demandForecast = query({
  args: { days: v.optional(v.number()) },
  handler: async (ctx, { days = 14 }) => {
    const since = Date.now() - days * DAY;
    const searches = await ctx.db
      .query("searches")
      .withIndex("by_at", (q) => q.gt("at", since))
      .collect();

    const byHour = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      requests: 0,
      unserved: 0,
    }));
    const byCorridor = new Map<string, { pair: string; requests: number; unserved: number }>();
    const byRoute = new Map<string, number>();

    for (const search of searches) {
      const { hour } = cityClock(search.at);
      const unserved = search.suggestedRoutes.length === 0;
      byHour[hour].requests++;
      if (unserved) byHour[hour].unserved++;

      const pair = `${search.fromName} → ${search.toName}`;
      const corridor = byCorridor.get(pair) ?? { pair, requests: 0, unserved: 0 };
      corridor.requests++;
      if (unserved) corridor.unserved++;
      byCorridor.set(pair, corridor);

      for (const code of search.suggestedRoutes) {
        byRoute.set(code, (byRoute.get(code) ?? 0) + 1);
      }
    }

    const busiest = [...byHour].sort((a, b) => b.requests - a.requests).slice(0, 3);
    const observedDays = Math.max(1, Math.min(days, Math.ceil((Date.now() - (searches[0]?.at ?? Date.now())) / DAY)));

    return {
      windowDays: days,
      totalRequests: searches.length,
      unservedRequests: searches.filter((s) => s.suggestedRoutes.length === 0).length,
      /** Requests per day in each hour — the shape of the commuting day. */
      byHour: byHour.map((h) => ({
        ...h,
        perDay: Number((h.requests / observedDays).toFixed(1)),
        peak: isPeak(h.hour),
      })),
      peakHours: busiest.filter((h) => h.requests > 0).map((h) => h.hour),
      topCorridors: [...byCorridor.values()]
        .sort((a, b) => b.requests - a.requests)
        .slice(0, 8),
      demandByRoute: [...byRoute.entries()]
        .map(([code, requests]) => ({ code, requests }))
        .sort((a, b) => b.requests - a.requests),
      /** Honest about how much there is to go on. */
      confidence:
        searches.length >= 200 ? "good" : searches.length >= 40 ? "thin" : "insufficient",
    };
  },
});

/* ------------------------------------------------- mobility intelligence -- */

/**
 * The state of service across the network — supply against demand, per route.
 *
 * Aggregate only: no commuter, driver or individual trip is identifiable here,
 * which is what makes it safe to hand to the assistant.
 */
export const serviceSnapshot = query({
  args: {},
  handler: async (ctx) => {
    const since = Date.now() - DAY;
    const [routes, live, trips, searches, stops] = await Promise.all([
      ctx.db.query("routes").withIndex("by_active", (q) => q.eq("active", true)).collect(),
      ctx.db.query("livePositions").collect(),
      ctx.db.query("trips").withIndex("by_started", (q) => q.gt("startedAt", since)).collect(),
      ctx.db.query("searches").withIndex("by_at", (q) => q.gt("at", since)).collect(),
      ctx.db.query("stops").collect(),
    ]);

    const activeByRoute = new Map<string, number>();
    for (const p of live) {
      activeByRoute.set(p.routeCode, (activeByRoute.get(p.routeCode) ?? 0) + 1);
    }

    const byRoute = routes.map((route) => {
      const active = activeByRoute.get(route.code) ?? 0;
      // Units spread over a round trip give this average wait.
      const effectiveHeadway = active > 0 ? (route.rideMinutes * 2) / active : null;
      const demand = searches.filter((s) => s.suggestedRoutes.includes(route.code)).length;
      return {
        code: route.code,
        name: route.name,
        vehicleType: route.vehicleType,
        distanceKm: route.distanceKm,
        activeUnits: active,
        plannedHeadwayMin: route.headwayMin,
        effectiveHeadwayMin: effectiveHeadway ? Math.round(effectiveHeadway) : null,
        /** Above 1 means commuters wait longer than the route plan promises. */
        serviceGap: effectiveHeadway
          ? Number((effectiveHeadway / route.headwayMin).toFixed(2))
          : null,
        requestsToday: demand,
        avgSpeedKph:
          active > 0
            ? Number(
                (
                  live
                    .filter((p) => p.routeCode === route.code)
                    .reduce((sum, p) => sum + p.speedKph, 0) / active
                ).toFixed(1),
              )
            : null,
      };
    });

    const undersupplied = byRoute
      .filter((r) => r.activeUnits === 0 || (r.serviceGap ?? 0) > 1.5)
      .sort((a, b) => b.requestsToday - a.requestsToday)
      .slice(0, 6);
    const oversupplied = byRoute
      .filter((r) => r.serviceGap !== null && r.serviceGap < 0.6 && r.requestsToday === 0)
      .slice(0, 4);

    return {
      at: Date.now(),
      cityHour: cityClock(Date.now()).hour,
      totals: {
        routes: routes.length,
        activeUnits: live.length,
        routesWithService: activeByRoute.size,
        tripsToday: trips.length,
        requestsToday: searches.length,
        unservedToday: searches.filter((s) => s.suggestedRoutes.length === 0).length,
        publishedStops: stops.filter((s) => s.status === "published").length,
        pendingStops: stops.filter((s) => s.status === "proposed").length,
        networkKm: Math.round(routes.reduce((sum, r) => sum + r.distanceKm, 0)),
      },
      byRoute: byRoute.sort((a, b) => b.activeUnits - a.activeUnits),
      undersupplied,
      oversupplied,
    };
  },
});
