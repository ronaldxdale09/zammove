import { internalMutation } from "./_generated/server";

/** Positional history older than a week stops being useful and starts costing. */
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

export const trimPings = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - KEEP_MS;
    const stale = await ctx.db
      .query("pings")
      .withIndex("by_at", (q) => q.lt("at", cutoff))
      .take(4000);
    for (const ping of stale) await ctx.db.delete(ping._id);
    return stale.length;
  },
});
