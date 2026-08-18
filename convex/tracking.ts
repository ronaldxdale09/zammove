/**
 * Live vehicle tracking.
 *
 * A driver taps Start Route; from then on the phone posts its GPS fix every
 * few seconds. Each in-service vehicle keeps exactly one `livePositions` row,
 * patched in place, so the commuter map subscribes to a small hot table rather
 * than a growing log. A coarser sample lands in `pings` for the LGU dashboard.
 */
import { v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { requireRole, requireUser, userFromToken } from "./lib/auth";
import { cumulativeKm, projectOnPath, type LngLat } from "../src/lib/geo";
import type { Doc } from "./_generated/dataModel";

const direction = v.union(v.literal("outbound"), v.literal("inbound"));
const occupancy = v.union(v.literal("seats"), v.literal("standing"), v.literal("full"));

/** How often a fix is also written to the analytics log. */
const PING_SAMPLE_MS = 30_000;

async function routeFor(
  ctx: QueryCtx | MutationCtx,
  code: string,
): Promise<Doc<"routes">> {
  const route = await ctx.db
    .query("routes")
    .withIndex("by_code", (q) => q.eq("code", code))
    .unique();
  if (!route) throw new Error(`Unknown route ${code}.`);
  return route;
}

/** Where along the route this fix sits, measured in the outbound direction. */
function progressOf(route: Doc<"routes">, at: LngLat): number {
  const geometry = route.geometry as LngLat[];
  return projectOnPath(geometry, at, cumulativeKm(geometry)).alongKm;
}

/* --------------------------------------------------------------- driver -- */

export const myVehicles = query({
  args: { token: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { token }) => {
    const user = await userFromToken(ctx, token ?? null);
    if (!user) return [];
    return await ctx.db
      .query("vehicles")
      .withIndex("by_driver", (q) => q.eq("driverId", user._id))
      .filter((q) => q.eq(q.field("simulated"), false))
      .collect();
  },
});

export const myActiveTrip = query({
  args: { token: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { token }) => {
    const user = await userFromToken(ctx, token ?? null);
    if (!user) return null;

    const trip = await ctx.db
      .query("trips")
      .withIndex("by_driver", (q) => q.eq("driverId", user._id))
      .filter((q) => q.eq(q.field("active"), true))
      .first();
    if (!trip) return null;

    const [vehicle, route, position] = await Promise.all([
      ctx.db.get(trip.vehicleId),
      routeFor(ctx, trip.routeCode),
      ctx.db
        .query("livePositions")
        .withIndex("by_trip", (q) => q.eq("tripId", trip._id))
        .unique(),
    ]);

    return {
      trip,
      vehicle,
      position,
      route: {
        code: route.code,
        name: route.name,
        color: route.color,
        distanceKm: route.distanceKm,
        geometry: route.geometry,
      },
    };
  },
});

export const registerVehicle = mutation({
  args: {
    token: v.string(),
    routeCode: v.string(),
    bodyNumber: v.string(),
    plateNumber: v.string(),
    seats: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, args.token, ["driver", "admin"]);
    const route = await routeFor(ctx, args.routeCode);

    return await ctx.db.insert("vehicles", {
      driverId: user._id,
      routeCode: args.routeCode,
      bodyNumber: args.bodyNumber.trim(),
      plateNumber: args.plateNumber.trim().toUpperCase(),
      vehicleType: route.vehicleType,
      seats: args.seats ?? 18,
      simulated: false,
    });
  },
});

export const startTrip = mutation({
  args: {
    token: v.string(),
    vehicleId: v.id("vehicles"),
    direction,
    lat: v.number(),
    lon: v.number(),
  },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, args.token, ["driver", "admin"]);
    const vehicle = await ctx.db.get(args.vehicleId);
    if (!vehicle || vehicle.driverId !== user._id) {
      throw new Error("That vehicle isn't registered to you.");
    }

    // One trip at a time — end any that was left running.
    const running = await ctx.db
      .query("trips")
      .withIndex("by_driver", (q) => q.eq("driverId", user._id))
      .filter((q) => q.eq(q.field("active"), true))
      .collect();
    for (const trip of running) {
      await ctx.db.patch(trip._id, { active: false, endedAt: Date.now() });
      const stale = await ctx.db
        .query("livePositions")
        .withIndex("by_trip", (q) => q.eq("tripId", trip._id))
        .unique();
      if (stale) await ctx.db.delete(stale._id);
    }

    const route = await routeFor(ctx, vehicle.routeCode);
    const tripId = await ctx.db.insert("trips", {
      vehicleId: vehicle._id,
      driverId: user._id,
      routeCode: vehicle.routeCode,
      direction: args.direction,
      startedAt: Date.now(),
      active: true,
      distanceKm: 0,
      passengers: 0,
    });

    await ctx.db.insert("livePositions", {
      tripId,
      vehicleId: vehicle._id,
      routeCode: vehicle.routeCode,
      direction: args.direction,
      lat: args.lat,
      lon: args.lon,
      heading: 0,
      speedKph: 0,
      progressKm: progressOf(route, [args.lon, args.lat]),
      occupancy: "seats",
      updatedAt: Date.now(),
    });

    return tripId;
  },
});

export const ping = mutation({
  args: {
    token: v.string(),
    tripId: v.id("trips"),
    lat: v.number(),
    lon: v.number(),
    heading: v.optional(v.number()),
    speedKph: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const trip = await ctx.db.get(args.tripId);
    if (!trip || trip.driverId !== user._id || !trip.active) {
      throw new Error("That trip isn't running.");
    }

    const position = await ctx.db
      .query("livePositions")
      .withIndex("by_trip", (q) => q.eq("tripId", trip._id))
      .unique();
    if (!position) throw new Error("That trip isn't broadcasting.");

    const route = await routeFor(ctx, trip.routeCode);
    const progressKm = progressOf(route, [args.lon, args.lat]);
    const now = Date.now();

    await ctx.db.patch(position._id, {
      lat: args.lat,
      lon: args.lon,
      heading: args.heading ?? position.heading,
      speedKph: args.speedKph ?? position.speedKph,
      progressKm,
      updatedAt: now,
    });

    await ctx.db.patch(trip._id, {
      distanceKm: Math.max(trip.distanceKm, Math.abs(progressKm)),
    });

    if (now - position.updatedAt >= PING_SAMPLE_MS) {
      await ctx.db.insert("pings", {
        tripId: trip._id,
        routeCode: trip.routeCode,
        lat: args.lat,
        lon: args.lon,
        speedKph: args.speedKph ?? 0,
        at: now,
      });
    }
  },
});

export const setOccupancy = mutation({
  args: { token: v.string(), tripId: v.id("trips"), occupancy },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const trip = await ctx.db.get(args.tripId);
    if (!trip || trip.driverId !== user._id) throw new Error("That trip isn't yours.");

    const position = await ctx.db
      .query("livePositions")
      .withIndex("by_trip", (q) => q.eq("tripId", trip._id))
      .unique();
    if (position) await ctx.db.patch(position._id, { occupancy: args.occupancy });
  },
});

export const countBoarding = mutation({
  args: { token: v.string(), tripId: v.id("trips"), delta: v.number() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const trip = await ctx.db.get(args.tripId);
    if (!trip || trip.driverId !== user._id) throw new Error("That trip isn't yours.");
    await ctx.db.patch(trip._id, {
      passengers: Math.max(0, trip.passengers + args.delta),
    });
  },
});

export const endTrip = mutation({
  args: { token: v.string(), tripId: v.id("trips") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const trip = await ctx.db.get(args.tripId);
    if (!trip || trip.driverId !== user._id) throw new Error("That trip isn't yours.");

    await ctx.db.patch(trip._id, { active: false, endedAt: Date.now() });
    const position = await ctx.db
      .query("livePositions")
      .withIndex("by_trip", (q) => q.eq("tripId", trip._id))
      .unique();
    if (position) await ctx.db.delete(position._id);
  },
});

/* ------------------------------------------------------------- commuter -- */

/** Every broadcasting vehicle, ready to draw. The map's live subscription. */
export const liveVehicles = query({
  args: { routeCode: v.optional(v.string()) },
  handler: async (ctx, { routeCode }) => {
    const positions = routeCode
      ? await ctx.db
          .query("livePositions")
          .withIndex("by_route", (q) => q.eq("routeCode", routeCode))
          .collect()
      : await ctx.db.query("livePositions").collect();

    const [vehicles, routes] = await Promise.all([
      ctx.db.query("vehicles").collect(),
      ctx.db.query("routes").collect(),
    ]);
    const vehicleById = new Map(vehicles.map((v) => [v._id, v]));
    const routeByCode = new Map(routes.map((r) => [r.code, r]));

    return positions.map((p) => {
      const vehicle = vehicleById.get(p.vehicleId);
      const route = routeByCode.get(p.routeCode);
      return {
        _id: p._id,
        tripId: p.tripId,
        routeCode: p.routeCode,
        routeName: route?.name ?? p.routeCode,
        color: route?.color ?? "#888888",
        vehicleType: vehicle?.vehicleType ?? "jeepney",
        bodyNumber: vehicle?.bodyNumber ?? "—",
        plateNumber: vehicle?.plateNumber ?? "—",
        seats: vehicle?.seats ?? 18,
        simulated: vehicle?.simulated ?? false,
        direction: p.direction,
        lat: p.lat,
        lon: p.lon,
        heading: p.heading,
        speedKph: p.speedKph,
        progressKm: p.progressKm,
        occupancy: p.occupancy,
        updatedAt: p.updatedAt,
      };
    });
  },
});

/** One vehicle, for the "Jeepney details" sheet. */
export const vehicleDetail = query({
  args: { tripId: v.id("trips") },
  handler: async (ctx, { tripId }) => {
    const trip = await ctx.db.get(tripId);
    if (!trip) return null;
    const [vehicle, route, position] = await Promise.all([
      ctx.db.get(trip.vehicleId),
      routeFor(ctx, trip.routeCode),
      ctx.db.query("livePositions").withIndex("by_trip", (q) => q.eq("tripId", tripId)).unique(),
    ]);
    if (!vehicle || !position) return null;

    return {
      trip: {
        _id: trip._id,
        startedAt: trip.startedAt,
        direction: trip.direction,
        passengers: trip.passengers,
      },
      vehicle: {
        bodyNumber: vehicle.bodyNumber,
        plateNumber: vehicle.plateNumber,
        vehicleType: vehicle.vehicleType,
        seats: vehicle.seats,
        simulated: vehicle.simulated,
      },
      route: {
        code: route.code,
        name: route.name,
        color: route.color,
        distanceKm: route.distanceKm,
        geometry: route.geometry,
      },
      position,
    };
  },
});

/** Live arrivals at one stop — "next jeepney in ~5 min", per route. */
export const arrivalsAtStop = query({
  args: { stopId: v.id("stops") },
  handler: async (ctx, { stopId }) => {
    const stop = await ctx.db.get(stopId);
    if (!stop) return [];

    const routes = await ctx.db.query("routes").collect();
    const positions = await ctx.db.query("livePositions").collect();
    const vehicles = await ctx.db.query("vehicles").collect();
    const vehicleById = new Map(vehicles.map((v) => [v._id, v]));

    const arrivals: {
      routeCode: string; routeName: string; color: string;
      etaMinutes: number; bodyNumber: string; occupancy: string; live: boolean;
    }[] = [];

    for (const code of stop.routeCodes) {
      const route = routes.find((r) => r.code === code);
      if (!route) continue;

      const geometry = route.geometry as LngLat[];
      const cumulative = cumulativeKm(geometry);
      const stopAlong = projectOnPath(geometry, [stop.lon, stop.lat], cumulative).alongKm;
      const kph = route.rideMinutes > 0 ? (route.distanceKm / route.rideMinutes) * 60 : 16;

      const approaching = positions
        .filter((p) => p.routeCode === code)
        .map((p) => {
          const total = cumulative[cumulative.length - 1];
          const target = p.direction === "outbound" ? stopAlong : total - stopAlong;
          const at = p.direction === "outbound" ? p.progressKm : total - p.progressKm;
          return { p, gapKm: target - at };
        })
        .filter((x) => x.gapKm > -0.1)
        .sort((a, b) => a.gapKm - b.gapKm);

      if (approaching.length) {
        for (const { p, gapKm } of approaching.slice(0, 2)) {
          arrivals.push({
            routeCode: code,
            routeName: route.name,
            color: route.color,
            etaMinutes: Math.max(1, Math.round((gapKm / Math.max(8, p.speedKph || kph)) * 60)),
            bodyNumber: vehicleById.get(p.vehicleId)?.bodyNumber ?? "—",
            occupancy: p.occupancy,
            live: true,
          });
        }
      } else {
        arrivals.push({
          routeCode: code,
          routeName: route.name,
          color: route.color,
          etaMinutes: Math.round(route.headwayMin / 2 + 1),
          bodyNumber: "—",
          occupancy: "seats",
          live: false,
        });
      }
    }

    return arrivals.sort((a, b) => a.etaMinutes - b.etaMinutes);
  },
});
