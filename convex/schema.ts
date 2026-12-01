import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/** A [lon, lat] pair, matching GeoJSON order (and MapLibre's). */
export const point = v.array(v.number());

export const vehicleType = v.union(
  v.literal("jeepney"),
  v.literal("modern-puj"),
  v.literal("bus"),
);

export const stopKind = v.union(
  v.literal("terminal"), // start/end of a route, jeepneys queue here
  v.literal("official"), // LGU-designated loading/drop point
  v.literal("loading"),  // roadside loading point along the corridor
);

/** Community moderation state, shared by stops and edits. */
export const reviewStatus = v.union(
  v.literal("published"), // seeded or approved — visible to everyone
  v.literal("proposed"),  // pinned by a commuter, awaiting approval
  v.literal("rejected"),
);

export const role = v.union(
  v.literal("commuter"),
  v.literal("driver"),
  v.literal("admin"),
);

export default defineSchema({
  /* ----------------------------------------------------------- accounts -- */

  users: defineTable({
    email: v.string(),
    name: v.string(),
    role,
    /** PBKDF2-SHA256, hashed in an action — never the raw password. */
    passwordHash: v.string(),
    passwordSalt: v.string(),
    /** Contribution reputation: approved pins minus rejected ones. */
    points: v.number(),
    createdAt: v.number(),
  })
    .index("by_email", ["email"])
    .index("by_role", ["role"]),

  sessions: defineTable({
    userId: v.id("users"),
    /** SHA-256 of the bearer token. The raw token only ever lives on the client. */
    tokenHash: v.string(),
    expiresAt: v.number(),
    createdAt: v.number(),
  })
    .index("by_token", ["tokenHash"])
    .index("by_user", ["userId"]),

  /* ------------------------------------------------------------ network -- */

  routes: defineTable({
    code: v.string(),
    name: v.string(),
    vehicleType,
    color: v.string(),
    /** Typical minutes between vehicles, used when no live vehicle is nearby. */
    headwayMin: v.number(),
    serviceStart: v.string(), // "04:30"
    serviceEnd: v.string(),
    /** Road-snapped polyline, outbound direction, [lon, lat][]. */
    geometry: v.array(point),
    distanceKm: v.number(),
    rideMinutes: v.number(),
    /** True once the LGU or enough commuters confirm the alignment. */
    verified: v.boolean(),
    active: v.boolean(),
  })
    .index("by_code", ["code"])
    .index("by_active", ["active"]),

  stops: defineTable({
    name: v.string(),
    kind: stopKind,
    lat: v.number(),
    lon: v.number(),
    routeCodes: v.array(v.string()),
    status: reviewStatus,
    /** Set when a commuter pinned this stop rather than it being seeded. */
    proposedBy: v.optional(v.id("users")),
    note: v.optional(v.string()),
    approvals: v.number(),
    rejections: v.number(),
    createdAt: v.number(),
  })
    .index("by_status", ["status"])
    .index("by_proposer", ["proposedBy"]),

  /** One vote per person per proposed stop. */
  stopVotes: defineTable({
    stopId: v.id("stops"),
    userId: v.id("users"),
    approve: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_stop", ["stopId"])
    .index("by_stop_user", ["stopId", "userId"])
    .index("by_user", ["userId"]),

  /* ------------------------------------------------------------ vehicles -- */

  vehicles: defineTable({
    driverId: v.id("users"),
    routeCode: v.string(),
    /** Painted on the body — how a commuter actually identifies the jeepney. */
    bodyNumber: v.string(),
    plateNumber: v.string(),
    vehicleType,
    seats: v.number(),
    simulated: v.boolean(),
  })
    .index("by_driver", ["driverId"])
    .index("by_route", ["routeCode"]),

  trips: defineTable({
    vehicleId: v.id("vehicles"),
    driverId: v.id("users"),
    routeCode: v.string(),
    direction: v.union(v.literal("outbound"), v.literal("inbound")),
    startedAt: v.number(),
    endedAt: v.optional(v.number()),
    active: v.boolean(),
    distanceKm: v.number(),
    /** Rough boarding count, tapped by the driver. Feeds the LGU dashboard. */
    passengers: v.number(),
  })
    .index("by_active", ["active"])
    .index("by_route_active", ["routeCode", "active"])
    .index("by_driver", ["driverId"])
    .index("by_started", ["startedAt"]),

  /** One row per in-service vehicle, patched in place. This is what the map
   *  subscribes to, so it stays small and hot. */
  livePositions: defineTable({
    tripId: v.id("trips"),
    vehicleId: v.id("vehicles"),
    routeCode: v.string(),
    direction: v.union(v.literal("outbound"), v.literal("inbound")),
    lat: v.number(),
    lon: v.number(),
    heading: v.number(),
    speedKph: v.number(),
    /** Distance travelled along the route polyline, in km. Drives ETAs. */
    progressKm: v.number(),
    occupancy: v.union(
      v.literal("seats"),   // seats available
      v.literal("standing"),
      v.literal("full"),
    ),
    updatedAt: v.number(),
  })
    .index("by_trip", ["tripId"])
    .index("by_route", ["routeCode"]),

  /** Sampled history for the mobility dashboard. Not read by the commuter app. */
  pings: defineTable({
    tripId: v.id("trips"),
    routeCode: v.string(),
    lat: v.number(),
    lon: v.number(),
    speedKph: v.number(),
    at: v.number(),
  })
    .index("by_route_at", ["routeCode", "at"])
    .index("by_at", ["at"]),

  /** Singleton control row for the demo fleet simulator. */
  simulation: defineTable({
    running: v.boolean(),
    /** Bumped on every start; a tick from an older generation exits quietly. */
    generation: v.number(),
    tickMs: v.number(),
    /** Hard stop, so a forgotten simulation cannot run up a bill. */
    stopAt: v.number(),
    startedAt: v.number(),
  }),

  /** Commuter-reported trips, so the dashboard sees demand and not just supply. */
  searches: defineTable({
    fromName: v.string(),
    toName: v.string(),
    fromLat: v.number(),
    fromLon: v.number(),
    toLat: v.number(),
    toLon: v.number(),
    /** Route codes of the itinerary we recommended, "" when nothing was found. */
    suggestedRoutes: v.array(v.string()),
    userId: v.optional(v.id("users")),
    at: v.number(),
  })
    .index("by_at", ["at"]),
});
