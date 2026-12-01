/**
 * Demo fleet.
 *
 * Real ZamMove tracking comes from drivers running the driver app. Until enough
 * of them are on board — and for demos, where you cannot put twenty jeepneys on
 * the road — this drives the seeded vehicles along their real route geometry so
 * the map, the ETAs and the dashboard all have something true-to-life to show.
 *
 * Simulated vehicles are flagged as such everywhere they surface, so nobody
 * mistakes them for a jeepney that is actually running.
 */
import { v } from "convex/values";
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { requireRole } from "./lib/auth";
import { cumulativeKm, pointAtKm, type LngLat } from "../src/lib/geo";
import type { Doc, Id } from "./_generated/dataModel";

const DEFAULT_TICK_MS = 3_000;
/** Simulations expire on their own; nobody has to remember to switch them off. */
const DEFAULT_RUN_MINUTES = 120;

/** Jeepney speeds by context, km/h. City traffic is the point, not the top speed. */
const SPEED = { crawl: 7, city: 19, highway: 34 };

export const status = query({
  args: {},
  handler: async (ctx) => {
    const state = await ctx.db.query("simulation").first();
    const live = await ctx.db.query("livePositions").collect();
    const vehicles = await ctx.db.query("vehicles").collect();
    const simulatedIds = new Set(vehicles.filter((v) => v.simulated).map((v) => v._id));
    return {
      running: state?.running ?? false,
      tickMs: state?.tickMs ?? DEFAULT_TICK_MS,
      stopAt: state?.stopAt ?? null,
      simulatedVehicles: live.filter((p) => simulatedIds.has(p.vehicleId)).length,
      realVehicles: live.filter((p) => !simulatedIds.has(p.vehicleId)).length,
      fleetSize: simulatedIds.size,
    };
  },
});

export const start = mutation({
  args: {
    token: v.string(),
    tickMs: v.optional(v.number()),
    minutes: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireRole(ctx, args.token, ["admin"]);

    const vehicles = await ctx.db.query("vehicles").collect();
    const simulated = vehicles.filter((v) => v.simulated);
    if (!simulated.length) throw new Error("No simulated vehicles. Seed the network first.");

    const routes = await ctx.db.query("routes").collect();
    const routeByCode = new Map(routes.map((r) => [r.code, r]));

    // Clear whatever the previous run left behind.
    await clearSimulated(ctx, simulated.map((v) => v._id));

    const now = Date.now();
    let placed = 0;

    for (const [i, vehicle] of simulated.entries()) {
      const route = routeByCode.get(vehicle.routeCode);
      if (!route) continue;

      const geometry = route.geometry as LngLat[];
      const cumulative = cumulativeKm(geometry);
      const totalKm = cumulative[cumulative.length - 1];

      // Space the units evenly along the corridor rather than bunching them at
      // the terminal, which is what a route in service actually looks like.
      const unitsOnRoute = simulated.filter((v) => v.routeCode === vehicle.routeCode).length;
      const slot = simulated.filter(
        (v, j) => v.routeCode === vehicle.routeCode && j < i,
      ).length;
      const progressKm = (totalKm * (slot + 0.35)) / Math.max(1, unitsOnRoute);
      const direction = slot % 2 === 0 ? "outbound" : "inbound";
      const at = pointAtKm(geometry, progressKm, cumulative);

      const tripId = await ctx.db.insert("trips", {
        vehicleId: vehicle._id,
        driverId: vehicle.driverId,
        routeCode: vehicle.routeCode,
        direction,
        startedAt: now,
        active: true,
        distanceKm: 0,
        passengers: 0,
      });

      await ctx.db.insert("livePositions", {
        tripId,
        vehicleId: vehicle._id,
        routeCode: vehicle.routeCode,
        direction,
        lat: at.point[1],
        lon: at.point[0],
        heading: direction === "outbound" ? at.heading : (at.heading + 180) % 360,
        speedKph: SPEED.city,
        progressKm,
        occupancy: "seats",
        updatedAt: now,
      });
      placed++;
    }

    const existing = await ctx.db.query("simulation").first();
    const generation = (existing?.generation ?? 0) + 1;
    const state = {
      running: true,
      generation,
      tickMs: Math.max(1000, args.tickMs ?? DEFAULT_TICK_MS),
      stopAt: now + (args.minutes ?? DEFAULT_RUN_MINUTES) * 60_000,
      startedAt: now,
    };
    if (existing) await ctx.db.patch(existing._id, state);
    else await ctx.db.insert("simulation", state);

    await ctx.scheduler.runAfter(state.tickMs, internal.simulator.tick, { generation });
    return { vehicles: placed };
  },
});

export const stop = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireRole(ctx, token, ["admin"]);
    const state = await ctx.db.query("simulation").first();
    if (state) await ctx.db.patch(state._id, { running: false });

    const vehicles = await ctx.db.query("vehicles").collect();
    await clearSimulated(ctx, vehicles.filter((v) => v.simulated).map((v) => v._id));
  },
});

/**
 * One step of the fleet. Advances every simulated vehicle along its route,
 * bounces it at the terminals, and reschedules itself.
 */
export const tick = internalMutation({
  args: { generation: v.number() },
  handler: async (ctx, { generation }) => {
    const state = await ctx.db.query("simulation").first();
    // A stale generation means a newer run took over; let this one die.
    if (!state || !state.running || state.generation !== generation) return;

    if (Date.now() > state.stopAt) {
      await ctx.db.patch(state._id, { running: false });
      const vehicles = await ctx.db.query("vehicles").collect();
      await clearSimulated(ctx, vehicles.filter((v) => v.simulated).map((v) => v._id));
      return;
    }

    const [positions, vehicles, routes] = await Promise.all([
      ctx.db.query("livePositions").collect(),
      ctx.db.query("vehicles").collect(),
      ctx.db.query("routes").collect(),
    ]);
    const simulatedIds = new Set(vehicles.filter((v) => v.simulated).map((v) => v._id));
    const routeByCode = new Map(routes.map((r) => [r.code, r]));

    const dtHours = state.tickMs / 3_600_000;
    const now = Date.now();
    // Sampled into the analytics log, so the predictive ETA has a past to learn
    // from rather than only ever knowing the present.
    const PING_EVERY_MS = 30_000;

    for (const position of positions) {
      if (!simulatedIds.has(position.vehicleId)) continue;
      const route = routeByCode.get(position.routeCode);
      if (!route) continue;

      const geometry = route.geometry as LngLat[];
      const cumulative = cumulativeKm(geometry);
      const totalKm = cumulative[cumulative.length - 1];

      const speedKph = speedFor(route, position.progressKm, totalKm);
      const step = speedKph * dtHours;

      let progressKm = position.progressKm + (position.direction === "outbound" ? step : -step);
      let direction = position.direction;

      // At a terminal the jeepney turns around and runs the route back.
      if (progressKm >= totalKm) {
        progressKm = totalKm - (progressKm - totalKm);
        direction = "inbound";
      } else if (progressKm <= 0) {
        progressKm = -progressKm;
        direction = "outbound";
      }

      const at = pointAtKm(geometry, progressKm, cumulative);

      if (now - position.updatedAt >= PING_EVERY_MS) {
        await ctx.db.insert("pings", {
          tripId: position.tripId,
          routeCode: position.routeCode,
          lat: at.point[1],
          lon: at.point[0],
          speedKph: Math.round(speedKph),
          at: now,
        });
      }

      await ctx.db.patch(position._id, {
        lat: at.point[1],
        lon: at.point[0],
        heading: direction === "outbound" ? at.heading : (at.heading + 180) % 360,
        speedKph: Math.round(speedKph),
        progressKm,
        direction,
        occupancy: occupancyFor(progressKm, totalKm),
        updatedAt: now,
      });
    }

    await ctx.scheduler.runAfter(state.tickMs, internal.simulator.tick, { generation });
  },
});

/** Slow in the city core and near terminals, faster on the highway sections. */
function speedFor(route: Doc<"routes">, progressKm: number, totalKm: number): number {
  const fromEnd = Math.min(progressKm, totalKm - progressKm);
  if (fromEnd < 0.4) return SPEED.crawl;

  const base = route.vehicleType === "bus" ? SPEED.highway : SPEED.city;
  // A deterministic wobble keeps vehicles from moving in lockstep without
  // needing randomness inside a mutation.
  const wobble = 0.75 + 0.5 * Math.abs(Math.sin(progressKm * 3.1 + totalKm));
  return Math.max(SPEED.crawl, base * wobble);
}

function occupancyFor(progressKm: number, totalKm: number): "seats" | "standing" | "full" {
  const fraction = progressKm / Math.max(0.1, totalKm);
  // Jeepneys fill up as they approach the city core, then empty out.
  const load = Math.sin(fraction * Math.PI);
  if (load > 0.86) return "full";
  if (load > 0.55) return "standing";
  return "seats";
}

async function clearSimulated(ctx: MutationCtx, vehicleIds: Id<"vehicles">[]) {
  const ids = new Set<string>(vehicleIds);
  for (const position of await ctx.db.query("livePositions").collect()) {
    if (ids.has(position.vehicleId)) await ctx.db.delete(position._id);
  }
  const running = await ctx.db
    .query("trips")
    .withIndex("by_active", (q) => q.eq("active", true))
    .collect();
  for (const trip of running) {
    if (ids.has(trip.vehicleId)) {
      await ctx.db.patch(trip._id, { active: false, endedAt: Date.now() });
    }
  }
}
