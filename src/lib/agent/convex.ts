import "server-only";

import { ConvexHttpClient } from "convex/browser";

const url = process.env.NEXT_PUBLIC_CONVEX_URL;

if (!url) {
  throw new Error("NEXT_PUBLIC_CONVEX_URL is not set. Run `npx convex dev`.");
}

/** Server-side reader for the transit network. The assistant's only source. */
export const convexServer = new ConvexHttpClient(url);
