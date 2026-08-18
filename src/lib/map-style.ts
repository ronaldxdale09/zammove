/**
 * ZamMove basemap.
 *
 * The map's job is to show routes, loading points and moving jeepneys. Anything
 * competing with those is noise — and the standard OpenStreetMap raster tiles
 * are full of it: every pharmacy, ATM, hotel and parking sign is painted into
 * the image, where no amount of styling can remove it.
 *
 * So the basemap is vector, drawn from the same OpenStreetMap data but rendered
 * to a quiet, near-monochrome style. That leaves the roads, the water and the
 * barangay names a commuter needs to orient, and gives the route colours the
 * whole rest of the palette to themselves.
 *
 * Set NEXT_PUBLIC_TILE_URL to fall back to raster tiles from your own server.
 */
import type { StyleSpecification } from "maplibre-gl";

const RASTER_TILE_URL = process.env.NEXT_PUBLIC_TILE_URL;

const ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors · routes mapped by the ZamMove community';

/** Quiet vector renderings of OpenStreetMap. No account, no API key. */
const VECTOR = {
  light: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
  dark: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
};

function raster(
  url: string,
  paint: Record<string, unknown>,
  background: string,
): StyleSpecification {
  return {
    version: 8,
    sources: {
      osm: {
        type: "raster",
        tiles: [url],
        tileSize: 256,
        maxzoom: 19,
        attribution: ATTRIBUTION,
      },
    },
    layers: [
      { id: "background", type: "background", paint: { "background-color": background } },
      { id: "osm", type: "raster", source: "osm", paint: paint as never },
    ],
  };
}

export const lightStyle = RASTER_TILE_URL
  ? raster(
      RASTER_TILE_URL,
      {
        "raster-saturation": -0.55,
        "raster-contrast": -0.1,
        "raster-brightness-min": 0.12,
        "raster-opacity": 0.9,
      },
      "#e8ecea",
    )
  : VECTOR.light;

export const darkStyle = RASTER_TILE_URL
  ? raster(
      RASTER_TILE_URL,
      {
        "raster-saturation": -0.72,
        "raster-brightness-min": 0.02,
        "raster-brightness-max": 0.42,
        "raster-contrast": 0.14,
        "raster-hue-rotate": 176,
        "raster-opacity": 0.85,
      },
      "#04191f",
    )
  : VECTOR.dark;

export const mapStyles = { light: lightStyle, dark: darkStyle };

/**
 * Layers to drop from the vector basemap once it loads.
 *
 * Almost nothing, in the end. This basemap is already spare — its only points
 * of interest are parks, attractions and stadiums, all of which are landmarks
 * worth keeping, and its building footprints are what give a street its shape.
 * Stripping those left the map so empty you could not tell one block from
 * another. House numbers are the one thing genuinely in the way.
 *
 * The landmarks a commuter actually steers by — the malls, the campuses, the
 * hospital, the fort — come from ZamMove's own network instead, where they are
 * already named and already tied to the routes that serve them.
 */
export const DECLUTTER = [/housenumber/];

/**
 * The sea, tinted to the app.
 *
 * Only the water. The basemap draws its roads in white against a pale ground,
 * so repainting the land erases the street network along with it — the ground
 * has to stay darker than the roads drawn on it. Giving the strait its own
 * colour is enough to make the map read as Zamboanga.
 */
export const BASEMAP_TINT = {
  light: { water: "#cfe1e9", waterLine: "#bcd5df" },
  dark: { water: "#07222c", waterLine: "#0b2c38" },
} as const;

/** Zamboanga City. */
export const ZAMBOANGA = {
  center: [122.0757, 6.9105] as [number, number],
  zoom: 12.4,
  /** How far the map may be panned — the whole city, including the barangays
   *  out along the coasts. */
  bounds: [
    [121.8, 6.7],
    [122.45, 7.2],
  ] as [[number, number], [number, number]],
  /**
   * The default view: the city proper, from Baliwasan across to Talon-Talon and
   * up to Pasonanca. Framing the *whole* network instead would zoom out until
   * the built-up area — where nearly every trip begins — is a smudge, because
   * the Labuan and Curuan services run tens of kilometres out of town.
   */
  cityProper: [
    [122.043, 6.893],
    [122.126, 6.959],
  ] as [[number, number], [number, number]],
};
