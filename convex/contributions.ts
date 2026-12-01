/**
 * Community mapping.
 *
 * The official route plan does not describe where jeepneys actually stop.
 * Commuters do. Anyone signed in can pin a loading or drop point they use; it
 * appears on the map immediately as *proposed*, and becomes part of the network
 * once enough other commuters confirm it from the ground.
 */
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireUser, userFromToken } from "./lib/auth";
import { stopKind } from "./schema";
import { distanceKm } from "../src/lib/geo";

/** Confirmations needed before a pinned stop joins the published network. */
export const APPROVALS_TO_PUBLISH = 3;
/** Rejections that retire a pin. */
export const REJECTIONS_TO_DROP = 3;
/** A new pin this close to an existing stop is the same stop. */
const DUPLICATE_RADIUS_KM = 0.06;

export const proposeStop = mutation({
  args: {
    token: v.string(),
    name: v.string(),
    kind: stopKind,
    lat: v.number(),
    lon: v.number(),
    routeCodes: v.array(v.string()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const name = args.name.trim();
    if (name.length < 3) throw new Error("Give the stop a name commuters will recognise.");

    const nearby = await ctx.db.query("stops").collect();
    const duplicate = nearby.find(
      (s) =>
        s.status !== "rejected" &&
        distanceKm([s.lon, s.lat], [args.lon, args.lat]) < DUPLICATE_RADIUS_KM,
    );
    if (duplicate) {
      throw new Error(`"${duplicate.name}" is already pinned right there.`);
    }

    return await ctx.db.insert("stops", {
      name,
      kind: args.kind,
      lat: args.lat,
      lon: args.lon,
      routeCodes: args.routeCodes,
      status: "proposed",
      proposedBy: user._id,
      note: args.note?.trim() || undefined,
      approvals: 0,
      rejections: 0,
      createdAt: Date.now(),
    });
  },
});

export const voteOnStop = mutation({
  args: { token: v.string(), stopId: v.id("stops"), approve: v.boolean() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const stop = await ctx.db.get(args.stopId);
    if (!stop) throw new Error("That stop is gone.");
    if (stop.status !== "proposed") throw new Error("That stop has already been decided.");
    if (stop.proposedBy === user._id) {
      throw new Error("Someone else has to confirm your own pin.");
    }

    const existing = await ctx.db
      .query("stopVotes")
      .withIndex("by_stop_user", (q) => q.eq("stopId", args.stopId).eq("userId", user._id))
      .unique();

    let approvals = stop.approvals;
    let rejections = stop.rejections;

    if (existing) {
      if (existing.approve === args.approve) return { status: stop.status };
      // Changing a vote moves it from one column to the other.
      await ctx.db.patch(existing._id, { approve: args.approve });
      approvals += args.approve ? 1 : -1;
      rejections += args.approve ? -1 : 1;
    } else {
      await ctx.db.insert("stopVotes", {
        stopId: args.stopId,
        userId: user._id,
        approve: args.approve,
        createdAt: Date.now(),
      });
      if (args.approve) approvals++;
      else rejections++;
    }

    let status: "published" | "proposed" | "rejected" = stop.status;
    if (approvals >= APPROVALS_TO_PUBLISH) status = "published";
    else if (rejections >= REJECTIONS_TO_DROP) status = "rejected";

    await ctx.db.patch(stop._id, { approvals, rejections, status });

    // Reputation follows the outcome, and only when the outcome lands.
    if (status !== stop.status && stop.proposedBy) {
      const proposer = await ctx.db.get(stop.proposedBy);
      if (proposer) {
        await ctx.db.patch(proposer._id, {
          points: Math.max(0, proposer.points + (status === "published" ? 5 : -2)),
        });
      }
    }

    return { status, approvals, rejections };
  },
});

/** The review queue: pins waiting on the community, newest first. */
export const pendingStops = query({
  args: { token: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { token }) => {
    const user = await userFromToken(ctx, token ?? null);
    const stops = await ctx.db
      .query("stops")
      .withIndex("by_status", (q) => q.eq("status", "proposed"))
      .collect();

    const rows = await Promise.all(
      stops.map(async (stop) => {
        const proposer = stop.proposedBy ? await ctx.db.get(stop.proposedBy) : null;
        const myVote = user
          ? await ctx.db
              .query("stopVotes")
              .withIndex("by_stop_user", (q) =>
                q.eq("stopId", stop._id).eq("userId", user._id),
              )
              .unique()
          : null;

        return {
          ...stop,
          proposerName: proposer?.name ?? "A commuter",
          isMine: !!user && stop.proposedBy === user._id,
          myVote: myVote ? (myVote.approve ? "approve" : "reject") : null,
          needed: APPROVALS_TO_PUBLISH - stop.approvals,
        };
      }),
    );

    return rows.sort((a, b) => b.createdAt - a.createdAt);
  },
});

/** A contributor's own record, for the account screen. */
export const myContributions = query({
  args: { token: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { token }) => {
    const user = await userFromToken(ctx, token ?? null);
    if (!user) return null;

    const [pinned, votes] = await Promise.all([
      ctx.db
        .query("stops")
        .withIndex("by_proposer", (q) => q.eq("proposedBy", user._id))
        .collect(),
      ctx.db
        .query("stopVotes")
        .withIndex("by_user", (q) => q.eq("userId", user._id))
        .collect(),
    ]);

    return {
      points: user.points,
      pinned: pinned.sort((a, b) => b.createdAt - a.createdAt),
      published: pinned.filter((s) => s.status === "published").length,
      awaiting: pinned.filter((s) => s.status === "proposed").length,
      confirmations: votes.length,
    };
  },
});

/** Contributors ranked by accepted pins. Shown on the community screen. */
export const leaderboard = query({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query("users").collect();
    return users
      .filter((u) => u.points > 0)
      .sort((a, b) => b.points - a.points)
      .slice(0, 10)
      .map((u) => ({ name: u.name, points: u.points, role: u.role }));
  },
});
