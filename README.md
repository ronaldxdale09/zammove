# ZamMove

**Public transport intelligence for Zamboanga City.**

People take motorcycles and cars because commuting by jeepney is *uncertain* —
which one do I take, where do I wait, where do I get off, is one even coming?
ZamMove removes that uncertainty, so leaving the private vehicle at home stops
being a sacrifice.

Ask it "KCC Mall → Pasonanca" and it answers with a plan, not a map:

> **R07 Baliwasan – WMSU → R05 Pasonanca – City Proper**
> Board at KCC Mall de Zamboanga · get off at Plaza Pershing · transfer to R05
> 42 min · ₱35 (₱28 discounted) · 1 transfer
> Next jeepney: body 121, arriving in 3 min

…and then shows that jeepney moving on the map.

---

## Buildathon DevFest 2026

Built on by **Team Aetherio** · live at **https://zammove.vercel.app**

ZamMove was started before the event: the route network, the trip planner,
live tracking, the driver and LGU tools, and the first version of the
assistant date from August 2026 (commits up to `8b9cc4e`). During DevFest 2026
the team added:

- **A new look:** maroon, gold and cream, animated SVG icons, and generated
  brand art (the jeepney mark, Zamboanga City Hall, the navbar skyline and the
  onboarding illustrations)
- **Desktop layout:** a top nav and three columns: the planner, the map, and a
  Route Guide panel
- **Phone layout:** a header with a menu, a four-tab bar, full-screen pages,
  and a Route Details screen with Track on Map
- **Onboarding:** a four-step welcome for first-time visitors (`/welcome`)
- **Live Map:** every route, filterable by area, with live unit counts (`/map`)
- **The assistant, redesigned:** a suggestion grid, trip cards with the fare,
  Track on Map and View Route, and a custom animated mark
- **Going live:** a production Convex backend and the Vercel deployment

Everything added at the event is in the commits tagged `devfest-2026`. To see
exactly what changed:

```bash
git diff 8b9cc4e devfest-2026
```

---

## What's in it

| | |
|---|---|
| **Where do I ride?** | Origin → destination trip planning over the whole network, with direct and one-transfer itineraries, ranked the way people actually choose (walking and waiting hurt more than riding). |
| **Route map** | 20 digitised routes snapped to the real OpenStreetMap road network, with terminals, LGU loading points and roadside stops. |
| **Live tracking** | Participating drivers broadcast GPS from the driver app. No hardware. |
| **Live ETA** | "Arriving in 5 min" from a real approaching unit; falls back to the route's usual frequency when nothing is broadcasting — and says which it is. |
| **Loading point navigation** | Walking directions to the exact bay to wait at, named. |
| **Jeepney details** | Route, direction, body number, plate, occupancy, speed, last fix. |
| **Driver mode** | Start Route → broadcast → End Route, plus occupancy and boarding counts. |
| **Community mapping** | Anyone can pin a loading point they use. Three confirmations from other commuters put it on the map. |
| **Mobility dashboard** | For the city: units in service, service-gap per route, busy corridors, and — the useful half — *demand with no route to serve it*. |
| **Ask ZamMove** | A conversation on top of the routing engine. Ask "how do I get from Yubenco Tetuan to Pasonanca?" and it answers from the network, never from memory — and draws the same itinerary on the map beside the answer. |
| **Predictive ETA** | Blends the approaching unit's own speed with what that route has actually managed at this hour of the week, and always says which it is leaning on. |
| **Demand & service intelligence** | Peak hours and busy corridors from real trip requests; under- and over-supplied routes from live units against the route plan. |

## Stack

- **Next.js 16.3** (App Router, Turbopack) + **React 19** + **Tailwind CSS v4**
- **Convex** for the database, reactive queries and scheduled work
- **mapcn** map components over **MapLibre GL**, on a quiet vector rendering of **OpenStreetMap** — no API key
- **shadcn/ui** primitives
- Custom session auth (PBKDF2 + bearer tokens), no third-party identity provider
- **AI SDK** + **OpenRouter** (DeepSeek) for the assistant — server-side only, tool-calling into Convex

## Getting started

```bash
npm install
npx convex dev          # first run configures the deployment and writes .env.local
npm run dev             # in a second terminal
```

Then seed the network and switch on the demo fleet:

```bash
npx convex run seed:run
```

Sign in as `lgu@zammove.ph` (password `zammove2026`), open **/dashboard**, and
press **Start demo fleet**. Thirty-nine units begin running the real corridors,
and the map, the ETAs and the dashboard all come alive.

### Demo accounts

| Account | Role | Sees |
|---|---|---|
| `commuter@zammove.ph` | commuter | Trip planning, pinning and confirming stops |
| `driver@zammove.ph` | driver | `/drive` — register a unit, broadcast a route |
| `lgu@zammove.ph` | admin | `/dashboard` — fleet, service gaps, demo fleet control |

All three use the password `zammove2026`. Change or remove them before this
goes anywhere real — see `convex/seed.ts`.

## The assistant

The rule the assistant is built around: **it does not know Zamboanga's routes —
its tools do.**

Every route number, loading point, fare and arrival estimate it states comes
from a tool call against the network in that same conversation. It cannot recall
a route from training data or infer that a jeepney "probably" runs somewhere,
because it has no path to an answer except `findPlace` → `planTrip` and the
other tools in `src/lib/agent/tools.ts`. Ask it for a jeepney to Cebu and it
says there isn't one rather than inventing a plausible route.

When it plans a trip, the page re-plans the same request against Convex and
paints that itinerary on the shared map — so the words and the map cannot
disagree.

```
src/lib/agent/tools.ts        the only way the model can learn anything
src/app/api/agent/chat/       the streaming route handler
convex/intelligence.ts        predictive ETA, demand forecast, service snapshot
```

The predictions are computed in Convex from observed data — the `pings` track
log, the `searches` demand log, live vehicle positions — not produced by the
model. `predictArrival` reports its `basis` (`live`, `live-and-history`,
`history`, `timetable`) so an estimate never sounds more certain than it is.

Set `OPENROUTER_API_KEY` in `.env.local`. The key is read only on the server;
the browser never sees it and never calls OpenRouter. No `appName` or `appUrl`
is passed to the provider, so OpenRouter's optional attribution headers
(`X-OpenRouter-Title`, `HTTP-Referer`) are not sent and the requests are not
tied to a named app — though usage is still metered against the key itself, as
it must be.

## The route network

There is no published dataset of Zamboanga's jeepney routes, so this repo builds
one and shows its work:

```bash
npm run network:generate
```

`scripts/generate-routes.mjs` takes the hand-authored route definitions in
`data/`, resolves every anchor against **OpenStreetMap Nominatim**, snaps the
waypoints onto the real road network with **OSRM**, samples loading points along
each corridor and reverse-geocodes them to actual street names, then folds
shared stops together so corridors become transfer points. The result is
committed to `src/data/generated/network.json`, so nothing at runtime depends on
those services.

Where OSM is wrong or ambiguous — a barangay node kilometres off its corridor, a
hospital name that matches a different facility — the anchor is **pinned** with a
recorded reason rather than silently accepted. Every route ships marked
*unverified*: the alignments are drawn from roads, not from riding them. That is
what the community layer is for.

```
data/anchors.json     landmarks and barangays, with pins and reasons
data/routes.json      route definitions: waypoints, colours, headways, fares
scripts/…             the generator
src/data/generated/   its output (committed)
```

## Layout

```
convex/               schema, auth, planner, tracking, contributions, dashboard, simulator
src/app/(commuter)/   the commuter shell — one persistent map, a sheet over it
src/app/drive/        driver console
src/app/dashboard/    city mobility dashboard
src/components/map/   map surface, route lines, vehicle and stop markers
src/lib/geo.ts        projection, slicing and interpolation, shared by both runtimes
```

The trip planner lives in `convex/planner.ts`. Twenty routes and ~100 stops fit
comfortably in one query, so it evaluates every route in both directions and
every one-transfer combination exactly, rather than approximating.

## Design

The identity is the **vinta** — Zamboanga's outrigger sailboat, whose sail is a
stack of hard-edged colour bands. Those six bands are the product's colour
system: they identify routes on the map, series in the dashboard, and
destinations in the nav. An itinerary is drawn as a sail whose bands are its
legs, sized by duration — so before reading a single number you can see how much
of the journey is riding and how much is you standing in the sun.

## Notes on going live

- **Tiles.** The basemap is a vector rendering of OpenStreetMap, stripped of
  the points of interest a transit map has no use for and tinted so the strait
  reads as water. Set `NEXT_PUBLIC_TILE_URL` to serve raster tiles from your own
  server instead; the OpenStreetMap standard tile server is fine for development
  but [not for production traffic](https://operations.osmfoundation.org/policies/tiles/).
- **Route data is unverified.** The alignments are a starting point for the
  community and the LGU to correct, not an official publication of the City
  Government of Zamboanga.
- **Driver location** is shared only while a route is running, and only as a
  vehicle position.

Map data © OpenStreetMap contributors.
