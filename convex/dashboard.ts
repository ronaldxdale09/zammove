/**
 * Government mobility dashboard.
 *
 * The point of this screen is not to admire live dots. It is to show the city
 * where public transport is failing commuters: which corridors are crowded,
 * which barangays are waiting too long, and where people are asking to travel
 * but no jeepney goes.
 */
import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireRole } from "./lib/auth";
import { distanceKm, type LngLat } from "../src/lib/geo";

const HOUR = 60 * 60 * 1000;

export const overview = query({
  args: { token: v.string(), windowHours: v.optional(v.number()) },
  handler: async (ctx, { token, windowHours = 24 }) => {
    await requireRole(ctx, token, ["admin"]);
    const since = Date.now() - windowHours * HOUR;

    const [routes, live, trips, stops, searches] = await Promise.all([
      ctx.db.query("routes").withIndex("by_active", (q) => q.eq("active", true)).collect(),
      ctx.db.query("livePositions").collect(),
      ctx.db.query("trips").withIndex("by_started", (q) => q.gt("startedAt", since)).collect(),
      ctx.db.query("stops").collect(),
      ctx.db.query("searches").withIndex("by_at", (q) => q.gt("at", since)).collect(),
    ]);

    const activeByRoute = new Map<string, number>();
    for (const p of live) {
      activeByRoute.set(p.routeCode, (activeByRoute.get(p.routeCode) ?? 0) + 1);
    }

    /* -- per-route service picture ---------------------------------------- */
    const byRoute = routes
      .map((route) => {
        const active = activeByRoute.get(route.code) ?? 0;
        const routeTrips = trips.filter((t) => t.routeCode === route.code);
        const passengers = routeTrips.reduce((sum, t) => sum + t.passengers, 0);

        // With `active` vehicles spread over a round trip, this is how long a
        // commuter waits on average.
        const effectiveHeadway = active > 0
          ? (route.rideMinutes * 2) / active
          : null;
        const demand = searches.filter((s) => s.suggestedRoutes.includes(route.code)).length;

        return {
          code: route.code,
          name: route.name,
          color: route.color,
          vehicleType: route.vehicleType,
          distanceKm: route.distanceKm,
          plannedHeadwayMin: route.headwayMin,
          activeVehicles: active,
          effectiveHeadwayMin: effectiveHeadway ? Math.round(effectiveHeadway) : null,
          trips: routeTrips.length,
          passengers,
          demand,
          /** Planned vs. actual wait — above 1 means commuters wait longer. */
          serviceGap: effectiveHeadway
            ? Number((effectiveHeadway / route.headwayMin).toFixed(2))
            : null,
        };
      })
      .sort((a, b) => b.activeVehicles - a.activeVehicles);

    /* -- underserved: demand exists, vehicles do not ----------------------- */
    const underserved = byRoute
      .filter((r) => r.activeVehicles === 0 || (r.serviceGap ?? 0) > 1.6)
      .sort((a, b) => b.demand - a.demand || (b.serviceGap ?? 9) - (a.serviceGap ?? 9))
      .slice(0, 6);

    /* -- busy corridors, by where vehicles actually are -------------------- */
    const corridorCells = new Map<string, { lat: number; lon: number; count: number; slow: number }>();
    for (const p of live) {
      const key = `${p.lat.toFixed(2)}:${p.lon.toFixed(2)}`;
      const cell = corridorCells.get(key) ?? { lat: +p.lat.toFixed(2), lon: +p.lon.toFixed(2), count: 0, slow: 0 };
      cell.count++;
      if (p.speedKph < 12) cell.slow++;
      corridorCells.set(key, cell);
    }
    const busyCorridors = [...corridorCells.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    /* -- trips over the window, hour by hour -------------------------------
       Buckets carry their start timestamp rather than an hour number: Convex
       runs in UTC, and a Zamboanga planner reading "11:00" for what was
       actually 19:00 is worse than no chart at all. The browser formats it. */
    const hours = Array.from({ length: Math.min(24, windowHours) }, (_, i) => {
      const end = Date.now() - i * HOUR;
      const start = end - HOUR;
      return {
        start,
        trips: trips.filter((t) => t.startedAt >= start && t.startedAt < end).length,
        searches: searches.filter((s) => s.at >= start && s.at < end).length,
      };
    }).reverse();

    /* -- demand the network cannot serve ---------------------------------- */
    const unserved = searches.filter((s) => s.suggestedRoutes.length === 0);
    const gapClusters = clusterUnserved(unserved);

    return {
      generatedAt: Date.now(),
      totals: {
        activeVehicles: live.length,
        routesWithService: activeByRoute.size,
        routes: routes.length,
        tripsToday: trips.length,
        passengersToday: trips.reduce((sum, t) => sum + t.passengers, 0),
        searches: searches.length,
        unservedSearches: unserved.length,
        networkKm: Math.round(routes.reduce((s, r) => s + r.distanceKm, 0)),
        publishedStops: stops.filter((s) => s.status === "published").length,
        pendingStops: stops.filter((s) => s.status === "proposed").length,
        avgSpeedKph: live.length
          ? Number((live.reduce((s, p) => s + p.speedKph, 0) / live.length).toFixed(1))
          : 0,
      },
      byRoute,
      underserved,
      busyCorridors,
      hours,
      gapClusters,
    };
  },
});

/** Group unserved searches that start near each other into service gaps. */
function clusterUnserved(
  searches: { fromLat: number; fromLon: number; fromName: string; toName: string }[],
  radiusKm = 1.2,
) {
  const clusters: {
    lat: number; lon: number; count: number; fromName: string; examples: string[];
  }[] = [];

  for (const s of searches) {
    const at: LngLat = [s.fromLon, s.fromLat];
    const near = clusters.find((c) => distanceKm([c.lon, c.lat], at) < radiusKm);
    if (near) {
      near.count++;
      if (near.examples.length < 3) near.examples.push(`${s.fromName} → ${s.toName}`);
    } else {
      clusters.push({
        lat: s.fromLat,
        lon: s.fromLon,
        count: 1,
        fromName: s.fromName,
        examples: [`${s.fromName} → ${s.toName}`],
      });
    }
  }
  return clusters.sort((a, b) => b.count - a.count).slice(0, 6);
}

/** Live vehicle feed for the dashboard map, with no commuter-facing trimming. */
export const liveFleet = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireRole(ctx, token, ["admin"]);
    const [positions, vehicles, routes] = await Promise.all([
      ctx.db.query("livePositions").collect(),
      ctx.db.query("vehicles").collect(),
      ctx.db.query("routes").collect(),
    ]);
    const vehicleById = new Map(vehicles.map((v) => [v._id, v]));
    const routeByCode = new Map(routes.map((r) => [r.code, r]));

    return positions.map((p) => ({
      _id: p._id,
      lat: p.lat,
      lon: p.lon,
      heading: p.heading,
      speedKph: p.speedKph,
      occupancy: p.occupancy,
      routeCode: p.routeCode,
      color: routeByCode.get(p.routeCode)?.color ?? "#888",
      bodyNumber: vehicleById.get(p.vehicleId)?.bodyNumber ?? "—",
      updatedAt: p.updatedAt,
    }));
  },
});
