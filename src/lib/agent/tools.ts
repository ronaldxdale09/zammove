import "server-only";

/**
 * The assistant's tools.
 *
 * Every fact the assistant states about Zamboanga's jeepneys has to come
 * through one of these. The model supplies the conversation; the routing engine
 * supplies the route. Nothing here lets it invent a corridor, a fare or an
 * arrival time — if the network cannot answer, the tool says so and the model
 * has to pass that on.
 */
import { tool } from "ai";
import { z } from "zod";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { convexServer } from "./convex";
import { distanceKm } from "@/lib/geo";

/** Rank a place name against the network's own vocabulary. */
function score(name: string, query: string): number {
  const haystack = name.toLowerCase();
  const needle = query.toLowerCase().trim();
  if (!needle) return Infinity;
  if (haystack === needle) return 0;
  if (haystack.startsWith(needle)) return 1;
  const index = haystack.indexOf(needle);
  if (index >= 0) return 2 + index / 100;
  const words = haystack.split(/[\s,.\-–]+/);
  if (words.some((w) => w.startsWith(needle))) return 3;
  // Every word of the query appearing somewhere is still a decent match.
  const parts = needle.split(/\s+/);
  if (parts.length > 1 && parts.every((p) => haystack.includes(p))) return 4;
  return Infinity;
}

export const findPlace = tool({
  description:
    "Resolve a Zamboanga place name to coordinates. Use this before planning a trip. " +
    "Searches ZamMove's own terminals, loading points and landmarks first, then " +
    "OpenStreetMap addresses. Returns several candidates when the name is ambiguous.",
  inputSchema: z.object({
    query: z
      .string()
      .describe("A place name as a commuter would say it, e.g. 'KCC', 'Tetuan', 'WMSU'"),
  }),
  execute: async ({ query }) => {
    const index = await convexServer.query(api.network.searchIndex, {});
    const matches = index.places
      .map((place) => ({ place, rank: score(place.name, query) }))
      .filter((row) => Number.isFinite(row.rank))
      .sort((a, b) => a.rank - b.rank)
      .slice(0, 5)
      .map(({ place }) => ({
        name: place.name,
        lat: place.lat,
        lon: place.lon,
        kind: place.kind,
        servedBy: place.routeCodes,
        source: "zammove-network" as const,
      }));

    if (matches.length > 0) return { found: true, candidates: matches };

    // Nothing in the network matched — try an address lookup.
    try {
      const url = new URL("https://nominatim.openstreetmap.org/search");
      url.searchParams.set("q", query);
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("limit", "4");
      url.searchParams.set("countrycodes", "ph");
      url.searchParams.set("viewbox", "121.80,7.25,122.50,6.70");
      url.searchParams.set("bounded", "1");
      const response = await fetch(url, {
        headers: { "User-Agent": "ZamMove/0.1 (community transit app)" },
        next: { revalidate: 3600 },
      });
      const raw = (await response.json()) as Array<{
        lat: string;
        lon: string;
        name?: string;
        display_name: string;
      }>;
      return {
        found: raw.length > 0,
        candidates: raw.map((item) => ({
          name: item.name || item.display_name.split(",")[0],
          lat: Number(item.lat),
          lon: Number(item.lon),
          kind: "address",
          servedBy: [] as string[],
          source: "openstreetmap" as const,
        })),
      };
    } catch {
      return { found: false, candidates: [], error: "Address lookup is unavailable." };
    }
  },
});

export const planTrip = tool({
  description:
    "Plan a jeepney trip between two points. This is the ONLY way to produce a route, " +
    "a fare or an itinerary — never describe a journey that did not come from here. " +
    "Pass coordinates from findPlace.",
  inputSchema: z.object({
    fromName: z.string(),
    fromLat: z.number(),
    fromLon: z.number(),
    toName: z.string(),
    toLat: z.number(),
    toLon: z.number(),
  }),
  execute: async (input) => {
    const result = await convexServer.query(api.planner.plan, input);
    if (result.itineraries.length === 0) {
      return {
        served: false,
        note:
          result.note ??
          "No jeepney route passes close enough to both points in the current network.",
        directKm: result.directKm,
      };
    }
    return {
      served: true,
      directKm: result.directKm,
      // Trimmed of geometry: the model needs the facts, not the polylines.
      itineraries: result.itineraries.map((itinerary) => ({
        id: itinerary.id,
        totalMinutes: itinerary.totalMinutes,
        walkMinutes: itinerary.walkMinutes,
        rideMinutes: itinerary.rideMinutes,
        waitMinutes: itinerary.waitMinutes,
        walkKm: itinerary.walkKm,
        transfers: itinerary.transfers,
        fare: itinerary.fare,
        hasLiveVehicle: itinerary.live,
        steps: itinerary.legs.map((leg) =>
          leg.type === "walk"
            ? {
                type: "walk" as const,
                minutes: leg.minutes,
                km: leg.km,
                to: leg.toName,
              }
            : {
                type: "ride" as const,
                route: leg.routeCode,
                routeName: leg.routeName,
                boardAt: leg.boardStop.name,
                alightAt: leg.alightStop.name,
                minutes: leg.minutes,
                km: leg.km,
                fare: leg.fare,
                waitMinutes: leg.waitMinutes,
                nextVehicle: leg.nextVehicle
                  ? {
                      bodyNumber: leg.nextVehicle.bodyNumber,
                      etaMinutes: leg.nextVehicle.etaMinutes,
                      occupancy: leg.nextVehicle.occupancy,
                    }
                  : null,
              },
        ),
      })),
    };
  },
});

export const listRoutes = tool({
  description:
    "List every jeepney route in the network, with length, vehicle type and how often it runs.",
  inputSchema: z.object({}),
  execute: async () => {
    const routes = await convexServer.query(api.network.listRoutes, {});
    return {
      routes: routes.map((route) => ({
        code: route.code,
        name: route.name,
        vehicleType: route.vehicleType,
        distanceKm: route.distanceKm,
        endToEndMinutes: route.rideMinutes,
        runsEveryMin: route.headwayMin,
        service: `${route.serviceStart}–${route.serviceEnd}`,
        verified: route.verified,
      })),
    };
  },
});

export const routeDetail = tool({
  description:
    "Everything about one route: its loading and drop points in order, transfers at each, and the units running it now.",
  inputSchema: z.object({
    code: z.string().describe("Route code, e.g. R05"),
  }),
  execute: async ({ code }) => {
    const upper = code.toUpperCase();
    const [data, live] = await Promise.all([
      convexServer.query(api.network.routeByCode, { code: upper }),
      convexServer.query(api.tracking.liveVehicles, { routeCode: upper }),
    ]);
    if (!data) return { found: false, note: `There is no route ${upper}.` };

    return {
      found: true,
      route: {
        code: data.route.code,
        name: data.route.name,
        vehicleType: data.route.vehicleType,
        distanceKm: data.route.distanceKm,
        endToEndMinutes: data.route.rideMinutes,
        runsEveryMin: data.route.headwayMin,
        service: `${data.route.serviceStart}–${data.route.serviceEnd}`,
        verified: data.route.verified,
      },
      stops: data.stops.map((stop) => ({
        name: stop.name,
        kind: stop.kind,
        transfersTo: stop.routeCodes.filter((c) => c !== upper),
      })),
      unitsRunningNow: live.length,
      units: live.map((vehicle) => ({
        bodyNumber: vehicle.bodyNumber,
        occupancy: vehicle.occupancy,
        speedKph: Math.round(vehicle.speedKph),
        heading: vehicle.direction,
        simulated: vehicle.simulated,
      })),
    };
  },
});

export const predictArrival = tool({
  description:
    "Predict when the next jeepney reaches a stop, blending the approaching unit's own " +
    "speed with what the route has actually managed at this hour of the week. Always " +
    "report the basis alongside the number.",
  inputSchema: z.object({
    stopName: z.string().describe("Name of the stop, as returned by findPlace or routeDetail"),
    routeCode: z.string().optional().describe("Restrict to one route"),
  }),
  execute: async ({ stopName, routeCode }) => {
    const index = await convexServer.query(api.network.searchIndex, {});
    const match = index.places
      .map((place) => ({ place, rank: score(place.name, stopName) }))
      .filter((row) => Number.isFinite(row.rank))
      .sort((a, b) => a.rank - b.rank)[0];

    if (!match) return { found: false, note: `No stop matches "${stopName}".` };

    const predictions = await convexServer.query(api.intelligence.predictArrival, {
      stopId: match.place.id as Id<"stops">,
      routeCode: routeCode?.toUpperCase(),
    });
    return { found: true, stop: match.place.name, predictions };
  },
});

export const demandForecast = tool({
  description:
    "When and where commuters are asking to travel, from ZamMove's own trip requests — " +
    "including the requests it could not serve. Use for questions about peak hours, " +
    "busy corridors or unmet demand.",
  inputSchema: z.object({
    days: z.number().optional().describe("How far back to look. Defaults to 14."),
  }),
  execute: async ({ days }) => convexServer.query(api.intelligence.demandForecast, { days }),
});

export const serviceSnapshot = tool({
  description:
    "The state of service across the network right now: units per route, the wait " +
    "commuters actually get against the route plan, and which routes are under- or " +
    "over-supplied. Use for planning and operations questions.",
  inputSchema: z.object({}),
  execute: async () => convexServer.query(api.intelligence.serviceSnapshot, {}),
});

export const nearbyStops = tool({
  description:
    "Loading points near a coordinate, nearest first. Use to answer 'where do I wait' " +
    "or 'what passes near me'.",
  inputSchema: z.object({
    lat: z.number(),
    lon: z.number(),
    radiusKm: z.number().optional().describe("Defaults to 0.8 km"),
  }),
  execute: async ({ lat, lon, radiusKm = 0.8 }) => {
    const index = await convexServer.query(api.network.searchIndex, {});
    const near = index.places
      .map((place) => ({ place, km: distanceKm([place.lon, place.lat], [lon, lat]) }))
      .filter((row) => row.km <= radiusKm)
      .sort((a, b) => a.km - b.km)
      .slice(0, 8)
      .map(({ place, km }) => ({
        name: place.name,
        kind: place.kind,
        walkMinutes: Math.max(1, Math.round((km * 1.32) / 4.4 * 60)),
        metres: Math.round(km * 1000),
        servedBy: place.routeCodes,
      }));
    return { count: near.length, stops: near };
  },
});

export const assistantTools = {
  findPlace,
  planTrip,
  listRoutes,
  routeDetail,
  predictArrival,
  demandForecast,
  serviceSnapshot,
  nearbyStops,
};
