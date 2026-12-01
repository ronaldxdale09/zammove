# ZamMove

**Public transport trip planning, live jeepney tracking, and mobility analytics for Zamboanga City.**

ZamMove removes the guesswork from commuting by jeepney — enter where you are and where you're going to see which route to take, where to board and transfer, the fare, and when the next unit arrives.

## Key Features

- **Trip Planner:** Origin → destination routing across 20 Zamboanga City corridors with direct and one-transfer itineraries, walking legs, fares (regular & discounted), and live ETAs.
- **Live Map & Tracking:** Interactive MapLibre vector map with real-time jeepney positions, stop markers, occupancy status, and route filtering.
- **AI Commuter Assistant:** Tool-grounded chat assistant that answers route, stop, fare, and arrival questions directly from Convex data and plots the itinerary on the map.
- **Community Mapping:** Commuters can pin loading points and confirm stops (3 confirmations publish a stop to the network).
- **Driver Mode (`/drive`):** Phone-based GPS broadcasting with route selection, occupancy toggle, and passenger boarding counter — no extra hardware required.
- **Mobility Dashboard (`/dashboard`):** Fleet overview, supply vs. demand hourly charts, underserved corridors, unserved demand clusters, CSV export, and a demo fleet simulator.

## Tech Stack

- **Frontend:** Next.js 16 (App Router), React 19, Tailwind CSS v4, shadcn/ui, MapLibre GL (`mapcn`)
- **Backend & Realtime:** Convex (database, reactive queries, scheduled jobs, custom session auth)
- **AI Assistant:** Vercel AI SDK + OpenRouter (server-side tool calling against Convex)
- **Geodata:** OpenStreetMap / OSRM-snapped route corridors

## Quick Start

```bash
npm install
npx convex dev          # configures Convex and generates .env.local
npm run dev             # starts Next.js in a second terminal
```

Seed the route network and demo accounts:

```bash
npx convex run seed:run
```

Add `OPENROUTER_API_KEY` to `.env.local` to enable the AI assistant.

## Demo Accounts

Password for all demo accounts: `zammove2026`

| Email | Role | Access |
| --- | --- | --- |
| `commuter@zammove.ph` | Commuter | Trip planner, live map, community stop pinning |
| `driver@zammove.ph` | Driver | `/drive` GPS broadcaster |
| `lgu@zammove.ph` | Admin | `/dashboard` mobility analytics & demo fleet toggle |

> Sign in as `lgu@zammove.ph`, visit `/dashboard`, and click **Start demo fleet** to simulate live jeepneys along the real corridors.

---

*Map data © OpenStreetMap contributors. Route alignments are community-maintained and not an official publication of the City Government of Zamboanga.*
