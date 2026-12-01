/**
 * Address lookup for places ZamMove doesn't know yet.
 *
 * The app searches its own stops and terminals first — instant, and the names
 * commuters actually use. This is the fallback for a street address or a shop,
 * proxied through the server so the OpenStreetMap usage policy (identify
 * yourself, cache, stay under a request per second) is honoured in one place
 * rather than by every browser tab.
 */
import { NextResponse } from "next/server";

const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const UA = "ZamMove/0.1 (community transit app for Zamboanga City)";

/** Zamboanga City only — this release does not cover anywhere else. */
const VIEWBOX = "121.80,7.25,122.50,6.70";

export const revalidate = 3600;

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim();
  if (!query || query.length < 3) {
    return NextResponse.json({ results: [] });
  }

  const url = new URL(NOMINATIM);
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "6");
  url.searchParams.set("countrycodes", "ph");
  url.searchParams.set("viewbox", VIEWBOX);
  url.searchParams.set("bounded", "1");
  url.searchParams.set("addressdetails", "1");

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      next: { revalidate: 3600 },
    });
    if (!response.ok) throw new Error(`nominatim ${response.status}`);

    const raw = (await response.json()) as Array<{
      lat: string;
      lon: string;
      name?: string;
      display_name: string;
      address?: Record<string, string>;
    }>;

    const results = raw.map((item) => {
      const address = item.address ?? {};
      const area =
        address.suburb ?? address.village ?? address.neighbourhood ?? address.city_district;
      const primary = item.name || item.display_name.split(",")[0];
      return {
        id: `osm:${item.lat}:${item.lon}`,
        name: area && area !== primary ? `${primary}, ${area}` : primary,
        lat: Number(item.lat),
        lon: Number(item.lon),
      };
    });

    return NextResponse.json({ results });
  } catch {
    // A failed lookup should never block the trip planner.
    return NextResponse.json({ results: [], error: "Address search is unavailable." });
  }
}
