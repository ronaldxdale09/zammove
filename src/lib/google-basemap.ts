/**
 * Google's roadmap as the basemap, with OpenStreetMap behind it.
 *
 * The map engine stays MapLibre, so every route line, stop, live jeepney and
 * pin keeps working unchanged — only the picture underneath changes. Google's
 * Map Tiles API serves that picture as plain image tiles once a session is
 * open; the session token is cached on the device until it expires, so a
 * returning visitor gets Google tiles on the first paint.
 *
 * If there is no key, the session can't be opened, or the tiles start failing
 * (quota, a revoked key, a network that blocks Google), the map falls back to
 * the OpenStreetMap vector basemap in `map-style.ts` and stays there for the
 * rest of the visit.
 */
import type { StyleSpecification } from "maplibre-gl";

const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;

export type BasemapTheme = "light" | "dark";

/**
 * A quiet, near-monochrome roadmap — Google's data drawn the way the old
 * Positron basemap drew OpenStreetMap: pale ground, thin pale roads, soft blue
 * water, and nothing labelled but the districts. The route colours are then
 * the only colour on the map.
 */
const CLEAN = [
  // Nothing competes with the network: no businesses, no transit, no shields.
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.land_parcel", stylers: [{ visibility: "off" }] },
  { featureType: "administrative", elementType: "geometry", stylers: [{ visibility: "off" }] },
  // Only the place names a commuter steers by.
  { featureType: "administrative.locality", elementType: "labels.text", stylers: [{ visibility: "on" }] },
  { featureType: "administrative.neighborhood", elementType: "labels.text", stylers: [{ visibility: "on" }] },
];

const LIGHT = [
  ...CLEAN,
  { elementType: "geometry", stylers: [{ color: "#f7f7f5" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#8a9096" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#fafafa" }, { weight: 3 }] },
  { featureType: "landscape.natural", elementType: "geometry", stylers: [{ color: "#f2f3f0" }] },
  { featureType: "road", elementType: "geometry.fill", stylers: [{ color: "#e6e6e4" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ visibility: "off" }] },
  { featureType: "road.highway", elementType: "geometry.fill", stylers: [{ color: "#e0e0de" }] },
  { featureType: "road.local", stylers: [{ visibility: "simplified" }, { lightness: 20 }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#d4e1e8" }] },
  { featureType: "water", elementType: "labels", stylers: [{ visibility: "off" }] },
];

const DARK = [
  ...CLEAN,
  { elementType: "geometry", stylers: [{ color: "#1c2023" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#7d868c" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#1c2023" }, { weight: 3 }] },
  { featureType: "landscape.natural", elementType: "geometry", stylers: [{ color: "#1f2427" }] },
  { featureType: "road", elementType: "geometry.fill", stylers: [{ color: "#2c3236" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ visibility: "off" }] },
  { featureType: "road.highway", elementType: "geometry.fill", stylers: [{ color: "#353c40" }] },
  { featureType: "road.local", stylers: [{ visibility: "simplified" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#07222c" }] },
  { featureType: "water", elementType: "labels", stylers: [{ visibility: "off" }] },
];

const STORE = (theme: BasemapTheme) => `zammove:gtiles:v2:${theme}`;
const FAILED = "zammove:gtiles:failed";

type Cached = { session: string; expiry: number };

export const googleConfigured = Boolean(KEY);

/** A session from this device's cache, if one is still good for an hour. */
export function cachedSession(theme: BasemapTheme): string | null {
  if (!KEY) return null;
  try {
    const raw = window.localStorage.getItem(STORE(theme));
    if (!raw) return null;
    const cached = JSON.parse(raw) as Cached;
    return cached.expiry * 1000 - Date.now() > 60 * 60 * 1000 ? cached.session : null;
  } catch {
    return null;
  }
}

/** Google already failed during this visit — don't keep trying. */
export function googleFailedThisVisit(): boolean {
  try {
    return window.sessionStorage.getItem(FAILED) === "1";
  } catch {
    return false;
  }
}

export function markGoogleFailed(): void {
  try {
    window.sessionStorage.setItem(FAILED, "1");
    window.localStorage.removeItem(STORE("light"));
    window.localStorage.removeItem(STORE("dark"));
  } catch {
    /* nowhere to remember it; the fallback still applies for this map */
  }
}

/** Open a Map Tiles session, giving up after `timeoutMs`. */
export async function openSession(
  theme: BasemapTheme,
  timeoutMs = 3000,
): Promise<string | null> {
  if (!KEY) return null;
  const cached = cachedSession(theme);
  if (cached) return cached;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`https://tile.googleapis.com/v1/createSession?key=${KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mapType: "roadmap",
        language: "en-US",
        region: "PH",
        scale: "scaleFactor2x",
        highDpi: true,
        styles: theme === "dark" ? DARK : LIGHT,
      }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { session?: string; expiry?: string };
    if (!body.session) return null;
    try {
      window.localStorage.setItem(
        STORE(theme),
        JSON.stringify({ session: body.session, expiry: Number(body.expiry) } satisfies Cached),
      );
    } catch {
      /* fine — it just won't be reused next visit */
    }
    return body.session;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/** The MapLibre style that paints Google's tiles for a session. */
export function googleStyle(session: string, theme: BasemapTheme): StyleSpecification {
  return {
    version: 8,
    // Only for symbol layers an overlay might add; the basemap itself is images.
    glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
    sources: {
      google: {
        type: "raster",
        tiles: [`https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=${session}&key=${KEY}`],
        // 512px images drawn at 256 — sharp on high-density screens.
        tileSize: 256,
        maxzoom: 20,
        attribution: `Map data ©${new Date().getFullYear()} Google`,
      },
    },
    layers: [
      {
        id: "background",
        type: "background",
        paint: { "background-color": theme === "dark" ? "#1c2023" : "#f7f7f5" },
      },
      { id: "google", type: "raster", source: "google" },
    ],
  };
}
