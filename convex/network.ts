/** Reads of the static-ish transit network: routes, stops and their geometry. */
import { v } from "convex/values";
import { query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";

/** Route metadata without geometry — cheap enough for lists and pickers. */
function summarise(route: Doc<"routes">) {
  const { geometry, ...rest } = route;
  return { ...rest, points: geometry.length };
}

export const listRoutes = query({
  args: {},
  handler: async (ctx) => {
    const routes = await ctx.db
      .query("routes")
      .withIndex("by_active", (q) => q.eq("active", true))
      .collect();
    routes.sort((a, b) => a.code.localeCompare(b.code));
    return routes.map(summarise);
  },
});

/** Full geometry for every route. Used once, when the map first paints. */
export const routeGeometry = query({
  args: {},
  handler: async (ctx) => {
    const routes = await ctx.db
      .query("routes")
      .withIndex("by_active", (q) => q.eq("active", true))
      .collect();
    return routes
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((r) => ({
        _id: r._id,
        code: r.code,
        name: r.name,
        color: r.color,
        vehicleType: r.vehicleType,
        verified: r.verified,
        geometry: r.geometry,
      }));
  },
});

export const routeByCode = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const route = await ctx.db
      .query("routes")
      .withIndex("by_code", (q) => q.eq("code", code))
      .unique();
    if (!route) return null;

    const stops = await ctx.db.query("stops").collect();
    const onRoute = stops
      .filter((s) => s.status !== "rejected" && s.routeCodes.includes(code))
      .sort((a, b) => a.name.localeCompare(b.name));

    return { route, stops: onRoute };
  },
});

/** Every stop a commuter is allowed to see, including pending proposals. */
export const listStops = query({
  args: { includeProposed: v.optional(v.boolean()) },
  handler: async (ctx, { includeProposed = true }) => {
    const stops = await ctx.db.query("stops").collect();
    return stops.filter((s) =>
      s.status === "published" || (includeProposed && s.status === "proposed"),
    );
  },
});

/**
 * Everything the search box needs: stops, terminals and route names, flattened
 * into one list the client can filter without a round trip per keystroke.
 */
export const searchIndex = query({
  args: {},
  handler: async (ctx) => {
    const [stops, routes] = await Promise.all([
      ctx.db.query("stops").collect(),
      ctx.db.query("routes").withIndex("by_active", (q) => q.eq("active", true)).collect(),
    ]);

    const places = stops
      .filter((s) => s.status !== "rejected")
      .map((s) => ({
        id: s._id as string,
        name: s.name,
        lat: s.lat,
        lon: s.lon,
        kind: s.kind,
        routeCodes: s.routeCodes,
        proposed: s.status === "proposed",
      }));

    return {
      places,
      routes: routes.map((r) => ({
        code: r.code,
        name: r.name,
        color: r.color,
        vehicleType: r.vehicleType,
      })),
    };
  },
});

export const networkStats = query({
  args: {},
  handler: async (ctx) => {
    const [routes, stops, live] = await Promise.all([
      ctx.db.query("routes").withIndex("by_active", (q) => q.eq("active", true)).collect(),
      ctx.db.query("stops").collect(),
      ctx.db.query("livePositions").collect(),
    ]);
    return {
      routes: routes.length,
      km: Math.round(routes.reduce((sum, r) => sum + r.distanceKm, 0)),
      stops: stops.filter((s) => s.status === "published").length,
      proposedStops: stops.filter((s) => s.status === "proposed").length,
      liveVehicles: live.length,
    };
  },
});
