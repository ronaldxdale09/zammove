import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";

export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

/** Hash a bearer token the same way it was hashed when the session was created. */
export async function hashToken(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return toHex(new Uint8Array(digest));
}

export function toHex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

/** PBKDF2-SHA256. Deliberately slow, so a leaked table is not a password list. */
export async function hashPassword(
  password: string,
  salt: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: new TextEncoder().encode(salt),
      iterations: 120_000,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return toHex(new Uint8Array(bits));
}

/** Compare in constant time so a wrong password leaks nothing by timing. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function randomToken(bytes = 32): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return toHex(buf);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Resolve a bearer token to its user, or null when absent/expired. */
export async function userFromToken(
  ctx: QueryCtx | MutationCtx,
  token: string | null | undefined,
): Promise<Doc<"users"> | null> {
  if (!token) return null;
  const tokenHash = await hashToken(token);
  const session = await ctx.db
    .query("sessions")
    .withIndex("by_token", (q) => q.eq("tokenHash", tokenHash))
    .unique();
  if (!session || session.expiresAt < Date.now()) return null;
  return await ctx.db.get(session.userId);
}

export async function requireUser(
  ctx: QueryCtx | MutationCtx,
  token: string | null | undefined,
): Promise<Doc<"users">> {
  const user = await userFromToken(ctx, token);
  if (!user) throw new Error("Sign in to continue.");
  return user;
}

export async function requireRole(
  ctx: QueryCtx | MutationCtx,
  token: string | null | undefined,
  roles: Doc<"users">["role"][],
): Promise<Doc<"users">> {
  const user = await requireUser(ctx, token);
  if (!roles.includes(user.role)) {
    throw new Error(`This needs a ${roles.join(" or ")} account.`);
  }
  return user;
}

/** Strip secrets before a user document crosses the wire. */
export function publicUser(user: Doc<"users">) {
  return {
    _id: user._id as Id<"users">,
    email: user.email,
    name: user.name,
    role: user.role,
    points: user.points,
    createdAt: user.createdAt,
  };
}
export type PublicUser = ReturnType<typeof publicUser>;
