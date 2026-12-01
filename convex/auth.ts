/**
 * ZamMove's own authentication.
 *
 * Passwords are hashed with PBKDF2 inside actions (the only place Convex gives
 * us Web Crypto's key-derivation primitives), and sessions are plain bearer
 * tokens: the client keeps the raw token, the database keeps only its SHA-256.
 * Every protected function takes the token as an argument, which keeps Convex's
 * reactive queries working exactly as they do for public data.
 */
import { v } from "convex/values";
import { action, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { role } from "./schema";
import {
  SESSION_TTL_MS,
  hashPassword,
  hashToken,
  normalizeEmail,
  publicUser,
  randomToken,
  safeEqual,
  userFromToken,
} from "./lib/auth";

const MIN_PASSWORD = 8;

/* -------------------------------------------------------------- internal -- */

export const _userByEmail = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, { email }) =>
    await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique(),
});

export const _createUser = internalMutation({
  args: {
    email: v.string(),
    name: v.string(),
    role,
    passwordHash: v.string(),
    passwordSalt: v.string(),
    tokenHash: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .unique();
    if (existing) throw new Error("That email already has an account.");

    const now = Date.now();
    const userId = await ctx.db.insert("users", {
      email: args.email,
      name: args.name,
      role: args.role,
      passwordHash: args.passwordHash,
      passwordSalt: args.passwordSalt,
      points: 0,
      createdAt: now,
    });
    await ctx.db.insert("sessions", {
      userId,
      tokenHash: args.tokenHash,
      expiresAt: now + SESSION_TTL_MS,
      createdAt: now,
    });
    return userId;
  },
});

export const _createSession = internalMutation({
  args: { userId: v.id("users"), tokenHash: v.string() },
  handler: async (ctx, { userId, tokenHash }) => {
    const now = Date.now();
    await ctx.db.insert("sessions", {
      userId,
      tokenHash,
      expiresAt: now + SESSION_TTL_MS,
      createdAt: now,
    });
  },
});

/* ---------------------------------------------------------------- public -- */

export const signUp = action({
  args: {
    email: v.string(),
    password: v.string(),
    name: v.string(),
    role: v.optional(role),
  },
  handler: async (ctx, args): Promise<{ token: string }> => {
    const email = normalizeEmail(args.email);
    const name = args.name.trim();

    if (!email.includes("@")) throw new Error("Enter a valid email address.");
    if (args.password.length < MIN_PASSWORD) {
      throw new Error(`Use at least ${MIN_PASSWORD} characters for your password.`);
    }
    if (!name) throw new Error("Enter the name you want other commuters to see.");

    const existing = await ctx.runQuery(internal.auth._userByEmail, { email });
    if (existing) throw new Error("That email already has an account.");

    const passwordSalt = randomToken(16);
    const passwordHash = await hashPassword(args.password, passwordSalt);
    const token = randomToken();

    await ctx.runMutation(internal.auth._createUser, {
      email,
      name,
      role: args.role ?? "commuter",
      passwordHash,
      passwordSalt,
      tokenHash: await hashToken(token),
    });

    return { token };
  },
});

export const signIn = action({
  args: { email: v.string(), password: v.string() },
  handler: async (ctx, args): Promise<{ token: string }> => {
    const email = normalizeEmail(args.email);
    const user = await ctx.runQuery(internal.auth._userByEmail, { email });

    // Same error either way — never reveal which half was wrong.
    const wrong = new Error("That email and password don't match.");
    if (!user) {
      // Burn comparable time so a missing account isn't detectable by timing.
      await hashPassword(args.password, "no-such-user");
      throw wrong;
    }

    const attempt = await hashPassword(args.password, user.passwordSalt);
    if (!safeEqual(attempt, user.passwordHash)) throw wrong;

    const token = randomToken();
    await ctx.runMutation(internal.auth._createSession, {
      userId: user._id,
      tokenHash: await hashToken(token),
    });
    return { token };
  },
});

export const signOut = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const tokenHash = await hashToken(token);
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_token", (q) => q.eq("tokenHash", tokenHash))
      .unique();
    if (session) await ctx.db.delete(session._id);
  },
});

/** Reactive: the app re-renders the moment a session is revoked or expires. */
export const me = query({
  args: { token: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { token }) => {
    const user = await userFromToken(ctx, token ?? null);
    return user ? publicUser(user) : null;
  },
});

/** Housekeeping: drop expired sessions. Called by the daily cron. */
export const purgeExpiredSessions = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const stale = await ctx.db.query("sessions").collect();
    let removed = 0;
    for (const session of stale) {
      if (session.expiresAt < now) {
        await ctx.db.delete(session._id);
        removed++;
      }
    }
    return removed;
  },
});
