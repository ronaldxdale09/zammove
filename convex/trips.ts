/**
 * Demand signals. Every trip a commuter plans is recorded (without who asked)
 * so the city can see where people want to go — including the trips the
 * network cannot serve today, which is the more useful half.
 */
import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { userFromToken } from "./lib/auth";

export const recordSearch = mutation({
  args: {
    token: v.optional(v.union(v.string(), v.null())),
    fromName: v.string(),
    toName: v.string(),
    fromLat: v.number(),
    fromLon: v.number(),
    toLat: v.number(),
    toLon: v.number(),
    suggestedRoutes: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await userFromToken(ctx, args.token ?? null);
    await ctx.db.insert("searches", {
      fromName: args.fromName,
      toName: args.toName,
      fromLat: args.fromLat,
      fromLon: args.fromLon,
      toLat: args.toLat,
      toLon: args.toLon,
      suggestedRoutes: args.suggestedRoutes,
      userId: user?._id,
      at: Date.now(),
    });
  },
});
