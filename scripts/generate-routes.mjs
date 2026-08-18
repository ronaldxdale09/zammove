/**
 * ZamMove — route network generator.
 *
 * Turns the hand-authored anchors + route definitions in /data into a real,
 * road-following transit network:
 *   1. refines every anchor against OpenStreetMap (Nominatim)
 *   2. snaps each route's waypoints onto the actual road network (OSRM)
 *   3. derives loading/drop points, reverse-geocoding them to real street names
 *   4. de-duplicates shared stops so corridors become transfer points
 *
 * Output: src/data/generated/network.json  (committed; no runtime dependency
 * on Nominatim/OSRM).
 *
 *   node scripts/generate-routes.mjs [--no-geocode] [--no-reverse]
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const UA = "ZamMove-Seed/0.1 (open-source transit mapping for Zamboanga City)";
const NOMINATIM = "https://nominatim.openstreetmap.org";
const OSRM = "https://router.project-osrm.org";

const args = new Set(process.argv.slice(2));
const DO_GEOCODE = !args.has("--no-geocode");
const DO_REVERSE = !args.has("--no-reverse");

const CACHE_PATH = resolve(ROOT, "data/.geocode-cache.json");
const cache = existsSync(CACHE_PATH)
  ? JSON.parse(readFileSync(CACHE_PATH, "utf8"))
  : {};
const saveCache = () =>
  writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log("›", ...a);

/* ------------------------------------------------------------------ geo -- */

const R_EARTH = 6371;
const toRad = (d) => (d * Math.PI) / 180;

function haversineKm(a, b) {
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.sin(dLon / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R_EARTH * Math.asin(Math.sqrt(h));
}

const round5 = (n) => Math.round(n * 1e5) / 1e5;

function pathLengthKm(coords) {
  let km = 0;
  for (let i = 1; i < coords.length; i++) km += haversineKm(coords[i - 1], coords[i]);
  return km;
}

/** Densify a straight segment so fallback geometry still animates smoothly. */
function interpolate(a, b, steps = 24) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

/* ------------------------------------------------------------- requests -- */

let lastNominatim = 0;
async function nominatim(path, params) {
  // Nominatim usage policy: at most 1 request per second.
  const wait = 1100 - (Date.now() - lastNominatim);
  if (wait > 0) await sleep(wait);
  lastNominatim = Date.now();
  const url = new URL(NOMINATIM + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
  if (!res.ok) throw new Error(`nominatim ${res.status}`);
  return res.json();
}

async function osrmRoute(coords) {
  const path = coords.map(([lon, lat]) => `${lon},${lat}`).join(";");
  const url = `${OSRM}/route/v1/driving/${path}?overview=full&geometries=geojson&continue_straight=true`;
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`osrm ${res.status}`);
  const json = await res.json();
  if (json.code !== "Ok" || !json.routes?.length) throw new Error(`osrm ${json.code}`);
  // `waypoints` carries each input coordinate snapped onto the road network —
  // the position a jeepney can actually stop at.
  return { route: json.routes[0], waypoints: json.waypoints ?? [] };
}

/* ------------------------------------------------------------- anchors --- */

async function resolveAnchors(anchors) {
  const out = {};
  for (const [id, a] of Object.entries(anchors)) {
    let { lat, lon } = a;
    let source = "seed";
    const cacheKey = `fwd:${a.query}`;

    if (DO_GEOCODE && !a.pin) {
      try {
        let hit = cache[cacheKey];
        if (hit === undefined) {
          const results = await nominatim("/search", {
            q: a.query,
            format: "jsonv2",
            limit: 5,
            countrycodes: "ph",
            // Bounding box around Zamboanga City (west,north,east,south).
            viewbox: "121.85,7.20,122.35,6.80",
            bounded: 1,
          });
          hit = results?.[0] ?? null;
          cache[cacheKey] = hit;
          saveCache();
        }
        if (hit) {
          const cand = [Number(hit.lon), Number(hit.lat)];
          const drift = haversineKm([lon, lat], cand);
          // Trust OSM only where it corroborates the seed. A name like "San
          // Roque" or a hospital's name matches several places in the city, and
          // a confident-looking hit 8 km away silently deforms a whole route.
          if (drift <= 6) {
            [lon, lat] = cand;
            source = "osm";
          } else {
            log(`  ! ${id}: OSM match ${drift.toFixed(1)}km away — keeping seed`);
          }
        }
      } catch (err) {
        log(`  ! ${id}: geocode failed (${err.message}) — keeping seed`);
      }
    }
    if (a.pin) source = "pinned";
    out[id] = { ...a, lat, lon, source };
    log(`  ${source === "osm" ? "✓" : source === "pinned" ? "📌" : "·"} ${id} → ${lat.toFixed(5)}, ${lon.toFixed(5)} (${source})`);
  }
  return out;
}

/* --------------------------------------------------------------- stops --- */

const stops = new Map(); // gridKey -> stop

/** ~110 m grid, so nearby points on shared corridors collapse into one stop. */
const gridKey = (lon, lat) => `${lon.toFixed(3)}:${lat.toFixed(3)}`;

function upsertStop({ lon, lat, name, kind, routeCode, anchorId }) {
  const key = gridKey(lon, lat);
  const existing = stops.get(key);
  if (existing) {
    if (!existing.routeCodes.includes(routeCode)) existing.routeCodes.push(routeCode);
    // A named anchor always wins over a generic "along the road" label.
    if (anchorId && !existing.anchorId) {
      existing.anchorId = anchorId;
      existing.name = name;
      existing.kind = kind;
    }
    return existing;
  }
  const stop = {
    id: `stop-${stops.size + 1}`,
    name,
    kind,
    lat,
    lon,
    anchorId: anchorId ?? null,
    routeCodes: [routeCode],
  };
  stops.set(key, stop);
  return stop;
}

async function reverseName(lon, lat) {
  const key = `rev:${lon.toFixed(4)}:${lat.toFixed(4)}`;
  if (cache[key] !== undefined) return cache[key];
  if (!DO_REVERSE) return null;
  try {
    const json = await nominatim("/reverse", {
      lat, lon, format: "jsonv2", zoom: 17, addressdetails: 1,
    });
    const addr = json?.address ?? {};
    const name =
      addr.road ?? addr.pedestrian ?? addr.neighbourhood ?? addr.suburb ?? addr.village ?? null;
    const area = addr.suburb ?? addr.village ?? addr.neighbourhood ?? null;
    const label = name && area && name !== area ? `${name}, ${area}` : (name ?? area);
    cache[key] = label;
    saveCache();
    return label;
  } catch {
    cache[key] = null;
    saveCache();
    return null;
  }
}

/** Walk the polyline dropping a loading point roughly every `everyKm`. */
function sampleAlong(coords, everyKm) {
  const picks = [];
  let acc = 0;
  for (let i = 1; i < coords.length; i++) {
    acc += haversineKm(coords[i - 1], coords[i]);
    if (acc >= everyKm) {
      picks.push({ coord: coords[i], index: i });
      acc = 0;
    }
  }
  return picks;
}

/* ---------------------------------------------------------------- main --- */

async function main() {
  const anchorsFile = JSON.parse(readFileSync(resolve(ROOT, "data/anchors.json"), "utf8"));
  const routesFile = JSON.parse(readFileSync(resolve(ROOT, "data/routes.json"), "utf8"));

  log(`Resolving ${Object.keys(anchorsFile.anchors).length} anchors against OpenStreetMap…`);
  const anchors = await resolveAnchors(anchorsFile.anchors);

  const routes = [];
  log(`Snapping ${routesFile.routes.length} routes to the road network…`);

  for (const def of routesFile.routes) {
    const waypoints = def.waypoints.map((id) => {
      const a = anchors[id];
      if (!a) throw new Error(`unknown anchor "${id}" in ${def.code}`);
      return { id, ...a, coord: [a.lon, a.lat] };
    });

    let geometry;
    let snapped = false;
    let durationMin = null;

    try {
      const { route: r, waypoints: snappedPoints } = await osrmRoute(
        waypoints.map((w) => w.coord),
      );
      geometry = r.geometry.coordinates;
      durationMin = r.duration / 60;
      snapped = true;

      // Move each anchor onto the road OSRM actually used. Without this, an
      // anchor guessed slightly off the network leaves a stop stranded metres —
      // sometimes kilometres — from the line it is supposed to serve, and the
      // trip planner can never board anyone there.
      for (const [i, w] of waypoints.entries()) {
        const location = snappedPoints[i]?.location;
        if (!location) continue;
        const drift = haversineKm(w.coord, location);
        if (drift > 1.5) {
          log(`  ! ${def.code}: "${w.name}" snapped ${drift.toFixed(1)}km onto the road network`);
        }
        w.coord = [round5(location[0]), round5(location[1])];
      }
    } catch (err) {
      log(`  ! ${def.code}: OSRM failed (${err.message}) — straight-line fallback`);
      geometry = [];
      for (let i = 1; i < waypoints.length; i++) {
        const seg = interpolate(waypoints[i - 1].coord, waypoints[i].coord);
        geometry.push(...(i === 1 ? seg : seg.slice(1)));
      }
    }

    // ~1 m precision is far finer than a jeepney's actual path; trimming the
    // decimals keeps the committed network file (and the Convex docs) small.
    geometry = geometry.map(([lon, lat]) => [round5(lon), round5(lat)]);

    const distanceKm = pathLengthKm(geometry);
    // Jeepneys in mixed city traffic average well under OSRM's free-flow speed.
    const rideMin = durationMin ? durationMin * 1.45 : (distanceKm / 18) * 60;

    const routeStops = [];

    // 1. Named anchors become the route's principal loading/drop points.
    for (const [i, w] of waypoints.entries()) {
      const terminal = i === 0 || i === waypoints.length - 1;
      const stop = upsertStop({
        lon: w.coord[0],
        lat: w.coord[1],
        name: w.name,
        kind: terminal ? "terminal" : w.kind === "terminal" ? "terminal" : "official",
        routeCode: def.code,
        anchorId: w.id,
      });
      routeStops.push(stop.id);
    }

    // 2. Fill the gaps with roadside loading points on real, named streets.
    for (const { coord } of sampleAlong(geometry, 1.4)) {
      const near = waypoints.some((w) => haversineKm(w.coord, coord) < 0.6);
      if (near) continue;
      const label = await reverseName(coord[0], coord[1]);
      const stop = upsertStop({
        lon: coord[0],
        lat: coord[1],
        name: label ? `${label} loading point` : `${def.name} loading point`,
        kind: "loading",
        routeCode: def.code,
      });
      if (!routeStops.includes(stop.id)) routeStops.push(stop.id);
    }

    routes.push({
      ...def,
      geometry,
      snapped,
      distanceKm: Number(distanceKm.toFixed(2)),
      rideMinutes: Math.round(rideMin),
      waypointAnchors: def.waypoints,
      stopIds: routeStops,
    });

    log(
      `  ${snapped ? "✓" : "·"} ${def.code} ${def.name} — ${distanceKm.toFixed(1)} km, ` +
        `${geometry.length} pts, ${routeStops.length} stops`,
    );
  }

  // Two sampled loading points can land on the same named street a few hundred
  // metres apart, which reads as a duplicate in a list. Fold them together.
  mergeSameStreetLoadingStops(routes);
  numberRemainingDuplicateNames();

  // Order stops along each route so "board here → alight there" stays sequential.
  const stopById = new Map([...stops.values()].map((s) => [s.id, s]));
  for (const route of routes) {
    route.stopIds.sort((a, b) => {
      const ia = nearestIndex(route.geometry, stopById.get(a));
      const ib = nearestIndex(route.geometry, stopById.get(b));
      return ia - ib;
    });
  }

  const network = {
    generatedAt: new Date().toISOString(),
    city: {
      name: "Zamboanga City",
      center: [122.079, 6.9214],
      bounds: [[121.85, 6.78], [122.35, 7.15]],
    },
    fare: routesFile.fare,
    anchors,
    routes,
    stops: [...stops.values()],
  };

  const outPath = resolve(ROOT, "src/data/generated/network.json");
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(network));

  const snappedCount = routes.filter((r) => r.snapped).length;
  const osmAnchors = Object.values(anchors).filter((a) => a.source === "osm").length;
  log("");
  log(`Wrote ${outPath}`);
  log(
    `${routes.length} routes (${snappedCount} road-snapped), ${network.stops.length} stops, ` +
      `${osmAnchors}/${Object.keys(anchors).length} anchors confirmed against OSM`,
  );
}


/** Collapse identically-named roadside loading points within `maxKm`. */
function mergeSameStreetLoadingStops(routes, maxKm = 1.0) {
  const byName = new Map();
  for (const stop of stops.values()) {
    if (stop.kind !== "loading") continue;
    const group = byName.get(stop.name) ?? [];
    group.push(stop);
    byName.set(stop.name, group);
  }

  const remap = new Map(); // removed stop id -> surviving stop id
  for (const group of byName.values()) {
    if (group.length < 2) continue;
    const kept = [];
    for (const stop of group) {
      const near = kept.find(
        (k) => haversineKm([k.lon, k.lat], [stop.lon, stop.lat]) <= maxKm,
      );
      if (near) {
        for (const code of stop.routeCodes) {
          if (!near.routeCodes.includes(code)) near.routeCodes.push(code);
        }
        remap.set(stop.id, near.id);
      } else {
        kept.push(stop);
      }
    }
  }

  if (!remap.size) return;
  for (const [key, stop] of [...stops.entries()]) {
    if (remap.has(stop.id)) stops.delete(key);
  }
  for (const route of routes) {
    route.stopIds = [...new Set(route.stopIds.map((id) => remap.get(id) ?? id))];
  }
  log(`  merged ${remap.size} duplicate loading points on shared streets`);
}


/** Long highways legitimately carry several loading points inside one barangay.
 *  Number the survivors so a list never shows the same label twice. */
function numberRemainingDuplicateNames() {
  const byName = new Map();
  for (const stop of stops.values()) {
    const group = byName.get(stop.name) ?? [];
    group.push(stop);
    byName.set(stop.name, group);
  }
  for (const [name, group] of byName) {
    if (group.length < 2) continue;
    // Order west→east, then south→north, so the numbering follows the corridor.
    group.sort((a, b) => a.lon - b.lon || a.lat - b.lat);
    group.forEach((stop, i) => {
      stop.name = name.replace(/ loading point$/, ` loading point ${i + 1}`);
    });
  }
}

function nearestIndex(geometry, stop) {
  if (!stop) return 0;
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < geometry.length; i++) {
    const d = haversineKm(geometry[i], [stop.lon, stop.lat]);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
