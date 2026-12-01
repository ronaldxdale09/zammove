/**
 * "Where do I ride?" — the question ZamMove exists to answer.
 *
 * Given two points anywhere in the city, this finds the jeepney itineraries a
 * commuter could actually follow: which route to take, which loading point to
 * walk to, where to get off, what it costs, and — when a participating vehicle
 * is broadcasting — how long until the next one reaches them.
 *
 * The search is deliberately small and exact rather than a general-purpose
 * routing engine: 20 routes and 88 stops fit comfortably in one query, so we
 * evaluate every route in both directions and every one-transfer combination.
 */
import { v } from "convex/values";
import { query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import {
  cumulativeKm,
  distanceKm,
  projectOnPath,
  sliceByKm,
  walkKm,
  walkMinutes,
  type LngLat,
} from "../src/lib/geo";
import { fareFor, type VehicleType } from "../src/lib/fare";

/** Nobody walks a kilometre in the Zamboanga sun to reach a jeepney. */
const MAX_ACCESS_WALK_KM = 0.9;
/** Below this, riding costs more time than walking. */
const MIN_RIDE_KM = 0.5;
/** Changing jeepneys costs more than the clock says — weight it honestly. */
const TRANSFER_PENALTY_MIN = 4;
const MAX_RESULTS = 4;

export type WalkLeg = {
  type: "walk";
  fromName: string;
  toName: string;
  minutes: number;
  km: number;
  path: LngLat[];
};

export type RideLeg = {
  type: "ride";
  routeCode: string;
  routeName: string;
  color: string;
  vehicleType: VehicleType;
  boardStop: { name: string; lat: number; lon: number; kind: string };
  alightStop: { name: string; lat: number; lon: number; kind: string };
  direction: "outbound" | "inbound";
  minutes: number;
  km: number;
  waitMinutes: number;
  headwayMin: number;
  fare: { regular: number; discounted: number };
  path: LngLat[];
  /** Present only when a vehicle on this route is broadcasting its position. */
  nextVehicle: {
    bodyNumber: string;
    plateNumber: string;
    etaMinutes: number;
    occupancy: string;
    lat: number;
    lon: number;
  } | null;
};

export type Leg = WalkLeg | RideLeg;

export type Itinerary = {
  id: string;
  legs: Leg[];
  totalMinutes: number;
  walkMinutes: number;
  rideMinutes: number;
  waitMinutes: number;
  transferMinutes: number;
  walkKm: number;
  transfers: number;
  fare: { regular: number; discounted: number };
  routeCodes: string[];
  /** True when at least one leg has a live vehicle behind its ETA. */
  live: boolean;
};

type RouteIndex = {
  doc: Doc<"routes">;
  geometry: LngLat[];
  cumulative: number[];
  totalKm: number;
  kphAvg: number;
  stops: StopOnRoute[];
};

type StopOnRoute = {
  doc: Doc<"stops">;
  alongKm: number;
  point: LngLat;
};

type Boarding = {
  route: RouteIndex;
  direction: "outbound" | "inbound";
  board: StopOnRoute;
  alight: StopOnRoute;
  rideKm: number;
  rideMinutes: number;
};

/* ---------------------------------------------------------------- index -- */

function buildIndex(
  routes: Doc<"routes">[],
  stops: Doc<"stops">[],
): RouteIndex[] {
  return routes.map((doc) => {
    const geometry = doc.geometry as LngLat[];
    const cumulative = cumulativeKm(geometry);
    const totalKm = cumulative[cumulative.length - 1];

    const onRoute: StopOnRoute[] = stops
      .filter((s) => s.status !== "rejected" && s.routeCodes.includes(doc.code))
      .map((s) => {
        const projection = projectOnPath(geometry, [s.lon, s.lat], cumulative);
        return { doc: s, alongKm: projection.alongKm, point: projection.point };
      })
      // A stop tagged onto a route but sitting far off its alignment is a data
      // error, not a boarding option.
      .filter((s) => distanceKm(s.point, [s.doc.lon, s.doc.lat]) < 0.35)
      .sort((a, b) => a.alongKm - b.alongKm);

    return {
      doc,
      geometry,
      cumulative,
      totalKm,
      kphAvg: doc.rideMinutes > 0 ? (doc.distanceKm / doc.rideMinutes) * 60 : 16,
      stops: onRoute,
    };
  });
}

/** Nearest boardable stop on a route, within comfortable walking distance. */
function nearestStop(route: RouteIndex, at: LngLat): StopOnRoute | null {
  let best: StopOnRoute | null = null;
  let bestKm = MAX_ACCESS_WALK_KM;
  for (const stop of route.stops) {
    const km = distanceKm([stop.doc.lon, stop.doc.lat], at);
    if (km < bestKm) {
      bestKm = km;
      best = stop;
    }
  }
  return best;
}

/** Can this route carry someone from `from` to `to`, and in which direction? */
function boardingFor(
  route: RouteIndex,
  from: LngLat,
  to: LngLat,
): Boarding | null {
  const board = nearestStop(route, from);
  const alight = nearestStop(route, to);
  if (!board || !alight || board.doc._id === alight.doc._id) return null;

  const rideKm = Math.abs(alight.alongKm - board.alongKm);
  if (rideKm < MIN_RIDE_KM) return null;

  // Jeepneys run the same road both ways; riding "inbound" just means boarding
  // a unit heading back toward the terminal.
  const direction = alight.alongKm > board.alongKm ? "outbound" : "inbound";

  return {
    route,
    direction,
    board,
    alight,
    rideKm,
    rideMinutes: (rideKm / route.kphAvg) * 60,
  };
}

/* ------------------------------------------------------------------ eta -- */

function waitFor(
  boarding: Boarding,
  live: Doc<"livePositions">[],
): { minutes: number; vehicle: Doc<"livePositions"> | null } {
  const headwayWait = Math.min(boarding.route.doc.headwayMin / 2 + 1, 20);

  const approaching = live
    .filter((p) => p.routeCode === boarding.route.doc.code)
    .filter((p) => p.direction === boarding.direction)
    .map((p) => {
      // Outbound units gain progress; inbound units count down from the far end.
      const boardAt =
        boarding.direction === "outbound"
          ? boarding.board.alongKm
          : boarding.route.totalKm - boarding.board.alongKm;
      const vehicleAt =
        boarding.direction === "outbound"
          ? p.progressKm
          : boarding.route.totalKm - p.progressKm;
      return { p, gapKm: boardAt - vehicleAt };
    })
    .filter((x) => x.gapKm > -0.15)
    .sort((a, b) => a.gapKm - b.gapKm);

  if (!approaching.length) return { minutes: Math.round(headwayWait), vehicle: null };

  const next = approaching[0];
  const speed = Math.max(8, next.p.speedKph || boarding.route.kphAvg);
  const minutes = Math.max(1, Math.round((Math.max(0, next.gapKm) / speed) * 60));
  return { minutes, vehicle: next.p };
}

/* ----------------------------------------------------------------- legs -- */

/** Below this, the loading point is where you already are — no leg to show. */
const NEGLIGIBLE_WALK_KM = 0.07;

/** A walk leg, or nothing at all when the two points are the same place. */
function maybeWalk(
  from: LngLat,
  to: LngLat,
  fromName: string,
  toName: string,
): WalkLeg[] {
  return distanceKm(from, to) < NEGLIGIBLE_WALK_KM ? [] : [walkLeg(from, to, fromName, toName)];
}

function walkLeg(
  from: LngLat,
  to: LngLat,
  fromName: string,
  toName: string,
): WalkLeg {
  const straight = distanceKm(from, to);
  return {
    type: "walk",
    fromName,
    toName,
    km: Number(walkKm(straight).toFixed(2)),
    minutes: Math.max(1, Math.round(walkMinutes(straight))),
    path: [from, to],
  };
}

function rideLeg(
  boarding: Boarding,
  live: Doc<"livePositions">[],
  vehicleById: Map<Id<"vehicles">, Doc<"vehicles">>,
): RideLeg {
  const { route, board, alight } = boarding;
  const wait = waitFor(boarding, live);
  const vehicleType = route.doc.vehicleType as VehicleType;

  return {
    type: "ride",
    routeCode: route.doc.code,
    routeName: route.doc.name,
    color: route.doc.color,
    vehicleType,
    direction: boarding.direction,
    boardStop: {
      name: board.doc.name, lat: board.doc.lat, lon: board.doc.lon, kind: board.doc.kind,
    },
    alightStop: {
      name: alight.doc.name, lat: alight.doc.lat, lon: alight.doc.lon, kind: alight.doc.kind,
    },
    minutes: Math.max(1, Math.round(boarding.rideMinutes)),
    km: Number(boarding.rideKm.toFixed(2)),
    waitMinutes: wait.minutes,
    headwayMin: route.doc.headwayMin,
    fare: fareFor(boarding.rideKm, vehicleType),
    path: sliceByKm(route.geometry, board.alongKm, alight.alongKm, route.cumulative),
    nextVehicle: wait.vehicle
      ? {
          // Joined by id, not by position — two units on the same corridor can
          // share a coordinate to five decimal places.
          bodyNumber: vehicleById.get(wait.vehicle.vehicleId)?.bodyNumber ?? "—",
          plateNumber: vehicleById.get(wait.vehicle.vehicleId)?.plateNumber ?? "—",
          etaMinutes: wait.minutes,
          occupancy: wait.vehicle.occupancy,
          lat: wait.vehicle.lat,
          lon: wait.vehicle.lon,
        }
      : null,
  };
}

function assemble(id: string, legs: Leg[]): Itinerary {
  let walkMin = 0, rideMin = 0, waitMin = 0, km = 0, regular = 0, discounted = 0;
  const routeCodes: string[] = [];
  let live = false;

  for (const leg of legs) {
    if (leg.type === "walk") {
      walkMin += leg.minutes;
      km += leg.km;
    } else {
      rideMin += leg.minutes;
      waitMin += leg.waitMinutes;
      regular += leg.fare.regular;
      discounted += leg.fare.discounted;
      routeCodes.push(leg.routeCode);
      if (leg.nextVehicle) live = true;
    }
  }

  const transfers = Math.max(0, routeCodes.length - 1);
  const transferMinutes = transfers * TRANSFER_PENALTY_MIN;
  return {
    id,
    legs,
    walkMinutes: walkMin,
    rideMinutes: rideMin,
    waitMinutes: waitMin,
    transferMinutes,
    walkKm: Number(km.toFixed(2)),
    totalMinutes: walkMin + rideMin + waitMin + transferMinutes,
    transfers,
    fare: { regular, discounted },
    routeCodes,
    live,
  };
}

/** Walking and waiting feel longer than riding — rank the way people choose. */
function score(itinerary: Itinerary): number {
  return (
    itinerary.rideMinutes +
    itinerary.walkMinutes * 1.7 +
    itinerary.waitMinutes * 1.3 +
    itinerary.transfers * 7
  );
}

/* ----------------------------------------------------------------- main -- */

export const plan = query({
  args: {
    fromLat: v.number(),
    fromLon: v.number(),
    fromName: v.string(),
    toLat: v.number(),
    toLon: v.number(),
    toName: v.string(),
  },
  handler: async (ctx, args): Promise<{ itineraries: Itinerary[]; directKm: number; note: string | null }> => {
    const from: LngLat = [args.fromLon, args.fromLat];
    const to: LngLat = [args.toLon, args.toLat];
    const directKm = distanceKm(from, to);

    const [routeDocs, stopDocs, live, vehicles] = await Promise.all([
      ctx.db.query("routes").withIndex("by_active", (q) => q.eq("active", true)).collect(),
      ctx.db.query("stops").collect(),
      ctx.db.query("livePositions").collect(),
      ctx.db.query("vehicles").collect(),
    ]);

    const vehicleById = new Map(vehicles.map((v) => [v._id, v]));
    const index = buildIndex(routeDocs, stopDocs);
    const itineraries: Itinerary[] = [];

    /* -- walk only ------------------------------------------------------- */
    if (directKm <= 1.1) {
      itineraries.push(
        assemble("walk", [walkLeg(from, to, args.fromName, args.toName)]),
      );
    }

    /* -- one route, no transfer ------------------------------------------ */
    const boardings: Boarding[] = [];
    for (const route of index) {
      const boarding = boardingFor(route, from, to);
      if (!boarding) continue;
      boardings.push(boarding);

      const ride = rideLeg(boarding, live, vehicleById);
      itineraries.push(
        assemble(`direct-${route.doc.code}`, [
          ...maybeWalk(from, [boarding.board.doc.lon, boarding.board.doc.lat], args.fromName, boarding.board.doc.name),
          ride,
          ...maybeWalk([boarding.alight.doc.lon, boarding.alight.doc.lat], to, boarding.alight.doc.name, args.toName),
        ]),
      );
    }

    /* -- one transfer ----------------------------------------------------- */
    if (itineraries.length < MAX_RESULTS) {
      const reachable = index
        .map((route) => ({ route, board: nearestStop(route, from) }))
        .filter((x) => x.board);
      const arriving = index
        .map((route) => ({ route, alight: nearestStop(route, to) }))
        .filter((x) => x.alight);

      for (const first of reachable) {
        for (const second of arriving) {
          if (first.route.doc.code === second.route.doc.code) continue;

          // An interchange is any stop both routes serve.
          const shared = first.route.stops.filter((s) =>
            s.doc.routeCodes.includes(second.route.doc.code),
          );

          let bestPair: { a: Boarding; b: Boarding; total: number } | null = null;
          for (const interchange of shared) {
            const onSecond = second.route.stops.find((s) => s.doc._id === interchange.doc._id);
            if (!onSecond) continue;

            const legA = boardingFor(first.route, from, [interchange.doc.lon, interchange.doc.lat]);
            const legB = boardingFor(second.route, [onSecond.doc.lon, onSecond.doc.lat], to);
            if (!legA || !legB) continue;

            const total = legA.rideMinutes + legB.rideMinutes;
            if (!bestPair || total < bestPair.total) bestPair = { a: legA, b: legB, total };
          }
          if (!bestPair) continue;

          // Pointless if either route already does the whole job on its own.
          if (boardings.some((b) => b.route.doc.code === first.route.doc.code)) continue;
          if (boardings.some((b) => b.route.doc.code === second.route.doc.code)) continue;

          const { a, b } = bestPair;
          itineraries.push(
            assemble(`xfer-${a.route.doc.code}-${b.route.doc.code}`, [
              ...maybeWalk(from, [a.board.doc.lon, a.board.doc.lat], args.fromName, a.board.doc.name),
              rideLeg(a, live, vehicleById),
              rideLeg(b, live, vehicleById),
              ...maybeWalk([b.alight.doc.lon, b.alight.doc.lat], to, b.alight.doc.name, args.toName),
            ]),
          );
        }
      }
    }

    /* -- rank, label the live vehicles, return ---------------------------- */
    const seen = new Set<string>();
    const ranked = itineraries
      .sort((x, y) => score(x) - score(y))
      .filter((it) => {
        const key = it.routeCodes.join(">") || "walk";
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, MAX_RESULTS);

    const note =
      ranked.length === 0
        ? directKm > 30
          ? "That trip is outside the routes ZamMove covers today."
          : "No jeepney route passes close enough to both points yet. Pin a loading point you know about and the community can add it."
        : null;

    return { itineraries: ranked, directKm: Number(directKm.toFixed(2)), note };
  },
});
