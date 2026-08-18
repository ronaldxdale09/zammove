/**
 * ZamMove basemap.
 *
 * Built on OpenStreetMap raster tiles — no API key, no vendor account, and the
 * same data the community can correct when Zamboanga's streets change.
 *
 * The dark variant is the identical tile source with MapLibre's raster paint
 * properties pushed toward the strait at dusk, so a driver on a night shift is
 * not staring into a white screen.
 */
import type { StyleSpecification } from "maplibre-gl";

const TILE_URL =
  process.env.NEXT_PUBLIC_TILE_URL ?? "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

const ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors · routes mapped by the ZamMove community';

function base(paint: Record<string, unknown>, background: string): StyleSpecification {
  return {
    version: 8,
    sources: {
      osm: {
        type: "raster",
        tiles: [TILE_URL],
        tileSize: 256,
        maxzoom: 19,
        attribution: ATTRIBUTION,
      },
    },
    layers: [
      { id: "background", type: "background", paint: { "background-color": background } },
      {
        id: "osm",
        type: "raster",
        source: "osm",
        paint: paint as never,
      },
    ],
  };
}

/** Desaturated and lightened, so the coloured route lines stay the loudest thing. */
export const lightStyle = base(
  {
    "raster-saturation": -0.45,
    "raster-contrast": -0.08,
    "raster-brightness-min": 0.12,
    "raster-opacity": 0.92,
  },
  "#e8ecea",
);

export const darkStyle = base(
  {
    "raster-saturation": -0.72,
    "raster-brightness-min": 0.02,
    "raster-brightness-max": 0.42,
    "raster-contrast": 0.14,
    "raster-hue-rotate": 176,
    "raster-opacity": 0.85,
  },
  "#04191f",
);

export const mapStyles = { light: lightStyle, dark: darkStyle };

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
