/**
 * Administrative account management.
 *
 * These are internal mutations: they are not part of the public API surface and
 * cannot be called from the browser. The only way in is the Convex CLI, which
 * already holds deployment credentials — so granting the admin role never
 * becomes something a request can ask for.
 */
import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { hashPassword, normalizeEmail, randomToken } from "./lib/auth";

/**
 * Create or update the account that holds the mobility dashboard, and stand
 * every other admin down.
 *
 * Demoting rather than deleting: an account that was an admin by mistake should
 * lose the role, not its contributions or its history.
 */
export const upsertAdmin = internalMutation({
  args: {
    email: v.string(),
    password: v.string(),
    name: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const email = normalizeEmail(args.email);
    if (!email.includes("@")) throw new Error("That is not a valid email address.");
    if (args.password.length < 8) {
      throw new Error("Use at least 8 characters for the admin password.");
    }

    const passwordSalt = randomToken(16);
    const passwordHash = await hashPassword(args.password, passwordSalt);

    const existing = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();

    let userId;
    if (existing) {
      await ctx.db.patch(existing._id, {
        role: "admin",
        passwordHash,
        passwordSalt,
        name: args.name ?? existing.name,
      });
      userId = existing._id;
      // Any session issued under the old password must stop working.
      const sessions = await ctx.db
        .query("sessions")
        .withIndex("by_user", (q) => q.eq("userId", existing._id))
        .collect();
      for (const session of sessions) await ctx.db.delete(session._id);
    } else {
      userId = await ctx.db.insert("users", {
        email,
        name: args.name ?? "City transport office",
        role: "admin",
        passwordHash,
        passwordSalt,
        points: 0,
        createdAt: Date.now(),
      });
    }

    const others = await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "admin"))
      .collect();
    const demoted: string[] = [];
    for (const user of others) {
      if (user._id === userId) continue;
      await ctx.db.patch(user._id, { role: "commuter" });
      demoted.push(user.email);
    }

    return { admin: email, created: !existing, demoted };
  },
});

/** Revoke every session for an account — for when a password has leaked. */
export const signOutEverywhere = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", normalizeEmail(email)))
      .unique();
    if (!user) return { revoked: 0 };

    const sessions = await ctx.db
      .query("sessions")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .collect();
    for (const session of sessions) await ctx.db.delete(session._id);
    return { revoked: sessions.length };
  },
});
