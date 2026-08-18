/**
 * Pure geometry helpers shared by the Convex backend and the browser.
 * No DOM, no Convex imports — safe to bundle into either runtime.
 */

/** [longitude, latitude] — GeoJSON / MapLibre order. */
export type LngLat = [number, number];

export type LatLon = { lat: number; lon: number };

const EARTH_KM = 6371.0088;
const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export function toLngLat(p: LatLon): LngLat {
  return [p.lon, p.lat];
}

export function distanceKm(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const lat1 = rad(a[1]);
  const lat2 = rad(b[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.sin(dLon / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearing(a: LngLat, b: LngLat): number {
  const φ1 = rad(a[1]);
  const φ2 = rad(b[1]);
  const Δλ = rad(b[0] - a[0]);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x =
    Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

export function pathLengthKm(path: LngLat[]): number {
  let km = 0;
  for (let i = 1; i < path.length; i++) km += distanceKm(path[i - 1], path[i]);
  return km;
}

/** Cumulative distance in km at each vertex of a polyline. */
export function cumulativeKm(path: LngLat[]): number[] {
  const out = new Array<number>(path.length);
  out[0] = 0;
  for (let i = 1; i < path.length; i++) {
    out[i] = out[i - 1] + distanceKm(path[i - 1], path[i]);
  }
  return out;
}

export type Projection = {
  /** Index of the polyline vertex the point snapped onto. */
  index: number;
  /** The snapped position on the line. */
  point: LngLat;
  /** How far the original point sits from the line, in km. */
  offsetKm: number;
  /** Distance travelled along the line to reach the snapped position, in km. */
  alongKm: number;
};

/**
 * Snap a point onto a polyline. Works segment-by-segment in a local planar
 * approximation, which is accurate at city scale and far cheaper than a proper
 * geodesic projection.
 */
export function projectOnPath(
  path: LngLat[],
  target: LngLat,
  cumulative?: number[],
): Projection {
  const cum = cumulative ?? cumulativeKm(path);
  // Metres per degree, corrected for latitude so x and y are comparable.
  const kx = Math.cos(rad(target[1]));
  let best: Projection = {
    index: 0,
    point: path[0],
    offsetKm: distanceKm(path[0], target),
    alongKm: 0,
  };

  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const ax = (a[0] - target[0]) * kx;
    const ay = a[1] - target[1];
    const bx = (b[0] - target[0]) * kx;
    const by = b[1] - target[1];
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    // t is where along this segment the perpendicular foot lands, clamped to it.
    const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
    const snapped: LngLat = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const offsetKm = distanceKm(snapped, target);
    if (offsetKm < best.offsetKm) {
      best = {
        index: t < 0.5 ? i - 1 : i,
        point: snapped,
        offsetKm,
        alongKm: cum[i - 1] + distanceKm(a, snapped),
      };
    }
  }
  return best;
}

/** The position `km` along a polyline, plus the heading at that position. */
export function pointAtKm(
  path: LngLat[],
  km: number,
  cumulative?: number[],
): { point: LngLat; heading: number; index: number } {
  const cum = cumulative ?? cumulativeKm(path);
  const total = cum[cum.length - 1];
  const target = Math.max(0, Math.min(total, km));

  let lo = 0;
  let hi = cum.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= target) lo = mid;
    else hi = mid;
  }

  const a = path[lo];
  const b = path[Math.min(lo + 1, path.length - 1)];
  const segment = cum[hi] - cum[lo];
  const t = segment === 0 ? 0 : (target - cum[lo]) / segment;
  return {
    point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
    heading: bearing(a, b),
    index: lo,
  };
}

/** The slice of a polyline between two along-track distances. */
export function sliceByKm(
  path: LngLat[],
  fromKm: number,
  toKm: number,
  cumulative?: number[],
): LngLat[] {
  const cum = cumulative ?? cumulativeKm(path);
  const start = Math.min(fromKm, toKm);
  const end = Math.max(fromKm, toKm);
  const out: LngLat[] = [pointAtKm(path, start, cum).point];
  for (let i = 0; i < path.length; i++) {
    if (cum[i] > start && cum[i] < end) out.push(path[i]);
  }
  out.push(pointAtKm(path, end, cum).point);
  return out;
}

export function boundsOf(points: LngLat[]): [LngLat, LngLat] {
  let minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
  for (const [lon, lat] of points) {
    if (lon < minLon) minLon = lon;
    if (lat < minLat) minLat = lat;
    if (lon > maxLon) maxLon = lon;
    if (lat > maxLat) maxLat = lat;
  }
  return [[minLon, minLat], [maxLon, maxLat]];
}

/* ------------------------------------------------------------- commuting -- */

/** Comfortable walking pace on Zamboanga sidewalks, in km/h. */
export const WALK_KPH = 4.4;
/** Streets are not straight lines; inflate crow-flight distance to match. */
export const WALK_DETOUR = 1.32;

export function walkMinutes(km: number): number {
  return (km * WALK_DETOUR) / WALK_KPH * 60;
}

export function walkKm(km: number): number {
  return km * WALK_DETOUR;
}
