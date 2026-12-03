# GATEWAY

**Calm, intelligent airport navigation, from the terminal door to your gate.**

GATEWAY answers the questions travellers actually have: *Where is my gate? How long will it take? How long is security? Which checkpoint should I use? Am I going to make it? What do I do now that my gate changed?*

This repository is a working prototype of a **phone app** (in a desktop browser it renders inside an iPhone-sized frame with a bottom tab bar):
- boarding-pass scanning and upload (IATA BCBP barcodes, decoded on the device) or flight-number entry, with a "My trip" screen that shows everything
- nine SITA APIs behind one server-side OAuth2 layer: flight status, weather, airport and airline reference, duration, schedule, historical punctuality, connections, FIDS boards and flight follower
- real A\* routing on a pedestrian graph
- checkpoint-aware journey planning
- a MapLibre indoor map
- a server-side SITA integration layer
- an OpenStreetMap explorer
- a complete demo mode that needs no API keys

<p>
  <img src="docs/screenshots/trip.png" width="49%" alt="My trip: boarding pass and live status" />
  <img src="docs/screenshots/navigate.png" width="49%" alt="Indoor route to the gate" />
</p>

---

## Quick start

```bash
npm install
```

```bash
npm run dev
```

Open <http://localhost:3000>. No keys are needed, and everything runs in demo mode.

Production build:

```bash
npm run build && npm start
```

Tests (routing, readiness, SITA mapper, OSM transform):

```bash
npm test
```

Requires Node 20+.

### A 2-minute demo script

0. **Pass** tab → **Create a sample** → **Save image**, then **Upload** that image. The barcode is decoded and **My trip** opens with the pass, live status, gate, readiness, destination weather and local time, flight facts, punctuality and alternatives. You can also **Enter a flight number** (e.g. `BA917`) or paste a BCBP string.
1. **Home** — tap **LH 1234**. Your flight appears like a wallet pass, with readiness ("You're on time.").
2. **Start navigation** — the route from Entrance 1 to Gate A7 is drawn. Security A is recommended because it has the lowest *walk + queue* total, not just the shortest queue.
3. **From → Change → Scan marker → Rail Station exit** — the start moves to Level 0. The route now includes an escalator, and the readiness status changes.
4. Choose **Step-free**. The route switches to the elevator.
5. **Preview walk** — watch a simulated walk with floor changes.
6. **Simulate gate change (demo)** — a notification appears, the gate is struck through and the route re-plans by itself.
7. **Security** — queue times, congestion and the personalised recommendation.
8. **Explore** — real airports from OpenStreetMap, with a data-quality report.

Demo flights to try: `LH1234` (Munich), `BA917` (London, tight on time), `AF1145` (delayed), `KL1772` and `IB3417` (bus gates on Level 0), `SK1622` (automatic gate change ~4 min into a session), `TP581` (departed).

---

## What's in the box

| Screen | Route | Highlights |
|---|---|---|
| Home | `/` | Greeting, smart search (flights, gates, destinations, airports, "coffee", "toilet"), your flight, board link, security snapshot, find nearby |
| Pass | `/pass` | Scan with the camera, upload a photo or screenshot, enter a flight number and date, paste a BCBP string, or create a sample pass |
| My trip | `/trip` | Wallet pass with barcode, live status, gate change, readiness, go-to-gate, destination weather and forecast, local time, flight tracker, flight facts and schedule, punctuality, alternatives, booking details |
| Board | `/board?iata=GWY&direction=D` | Departures and arrivals board for any airport (SITA FIDS) |
| Flight details | `/flights/LH1234` | Status, delay, terminal/gate/boarding, gate-change banner, readiness, add to trip |
| Navigate | `/navigate?flight=LH1234` · `?gate=A7` · `?category=cafe` | Indoor map, floor switcher, route, checkpoint comparison, turn-by-turn steps, accessibility modes, manual positioning, walk preview |
| Security | `/security` | Waits, congestion, last update, provenance, recommendation for *your* gate |
| Explore | `/explore?iata=ZRH` | OSM airport data, levels, completeness score, limitations, ODbL attribution |
| Data sources | `/status` | What's live, simulated or pending; demo controls |

### Data honesty

Every payload carries `meta.source`, which the UI shows as a pill:

- **live** (green): fetched from the upstream API just now
- **cached** (grey): from cache, flagged *stale* if upstream is failing
- **demo** (violet): always labelled **Simulated**, never "live"

The demo airport, Gateway International (GWY), is fictional. GATEWAY never claims indoor positioning. Your position is set from a landmark, a map tap, or a (simulated) QR marker scan, and it is labelled as such.

---

## Architecture

```
src/
  app/                      Next.js App Router pages + API routes
    api/flights             GET ?q=  search        GET /[flightNumber]
    api/airports/[iata]     /map (routable graph), /departures
    api/waittimes/[iata]    security queue times
    api/osm/[iata]          OSM features + quality (cached, rate-limited)
    api/status              integration status (no secrets)
    api/demo/gate-change    POST — demo only
    api/insights            GET ?carrier&number&from&to[&date&departure] — everything about a trip
    api/weather/[iata]      SITA Weather
    api/board/[iata]        SITA FIDS (?direction=A|D)
    api/follower            SITA Flight Follower image
    api/reference/…         SITA Airport / Airline Reference
  lib/
    types.ts                domain model + provenance (the API contract)
    navigation/             graph.ts (A*), planner.ts (checkpoint choice),
                            instructions.ts (steps), readiness.ts
    airport/demo-airport.ts the demo terminal: nodes, edges, gates, POIs, floor plan
    osm/                    Overpass query, OSM→GATEWAY transform, quality report
    bcbp.ts                 IATA boarding-pass barcode parser (Res. 792)
    barcode.ts              on-device decoding (BarcodeDetector / ZXing), PDF417 rendering
    reference-data.ts       bundled airport/airline facts for offline use
    server/                 server-only: config, cache, http
      sita/                 products.ts (all SITA APIs), OAuth2 token provider,
                            client (per-product rate limits), Flight Status mapper,
                            insight-mappers.ts (weather, reference, duration,
                            schedule, historical, connection, FIDS), wait-time slot
      providers/            demo flights + simulated waits
      services/             choose live / cached / demo per request
  components/               UI: map/, navigate/, flight/, security/, explore/, ui/
  hooks/                    data fetching with polling, trip, position, readiness
db/schema.sql               PostgreSQL target schema
docs/                       SITA_INTEGRATION.md, OSM.md
tests/                      vitest
```

**Stack.** Next.js 16 (App Router, route handlers as the backend), React 19, TypeScript, Tailwind CSS 4, MapLibre GL JS 6, Motion and Lucide. The UI primitives are hand-built in the shadcn style, so nothing needs a CLI to set up.

**Routing.**
- The airport is a graph. Nodes are entrances, corridor junctions, checkpoints, gates, elevators, escalators and stairs. Edges are walkable links with kind and accessibility attributes.
- A\* runs on travel *time*:
  - walking at 1.3 m/s (relaxed pace: 1.0 m/s)
  - moving walkways add 0.65 m/s
  - fixed costs for elevator (45 s), escalator (20 s) and stairs (25 s)
- Modes: *Fastest*, *Avoid stairs* and *Step-free* (elevators only).
- Security edges are one-way (landside → airside).
- For landside → airside trips, the planner evaluates each open checkpoint as `walk(start→cp) + queue(cp) + walk(cp→gate)` and recommends the lowest total. The traveller can override it.

**Readiness.**
- `slack = (boarding − now) − (walk + queue)` gives *relaxed* / *on time* / *leave now* / *go straight to gate* / *may miss*.
- It uses the published boarding time when there is one. Otherwise it uses departure − 30 min and says so.
- "Leave by" keeps a 10-minute comfort buffer.

**Map.**
- The demo terminal is drawn from local-metre polygons projected to lng/lat, on a blank MapLibre style with no tile dependency.
- Markers are DOM elements styled to match the app. Zoom tiers keep the map calm.
- Route segments on other floors are drawn dashed.

---

## Environment variables

See [`.env.example`](.env.example). All are optional.

| Variable | Side | Purpose |
|---|---|---|
| `GATEWAY_DATA_MODE` | server | `auto` (default), `demo` or `live` |
| `SITA_CLIENT_ID` | server | SITA API key (OAuth2 client_id) |
| `SITA_CLIENT_SECRET` | server | SITA consumer secret |
| `SITA_API_BASE_URL` | server | default `https://sitaopen.api.aero/flifo` |
| `SITA_TOKEN_URL` | server | override token URL (default `{base}/oauth/token`) |
| `SITA_TIMEOUT_MS` | server | upstream timeout |
| `SITA_PRODUCTS` | server | comma-separated SITA products your key is subscribed to (default: all) |
| `SITA_<PRODUCT>_BASE_URL`, `SITA_<PRODUCT>_TOKEN_URL` | server | per-product overrides, e.g. SITA QA hosts |
| `SITA_WAITTIME_API_URL` | server | reserved for the wait-time adapter (see docs) |
| `OVERPASS_API_URL` | server | use your own instance in production |
| `OSM_CACHE_DIR`, `OSM_CACHE_TTL_HOURS`, `OSM_USER_AGENT` | server | OSM cache and etiquette |
| `NEXT_PUBLIC_BASEMAP_STYLE_URL` | client | basemap style for the Explorer |

Secrets never use the `NEXT_PUBLIC_` prefix and are read only in `server-only` modules.

## Connecting real SITA credentials

Short version: put `SITA_CLIENT_ID` and `SITA_CLIENT_SECRET` in `.env.local` and restart. `/status` will show **Live** for flights. Full details, including verified endpoints, auth, rate limits and what remains to confirm with SITA, are in [docs/SITA_INTEGRATION.md](docs/SITA_INTEGRATION.md).

## Official airport data

Routing at a real airport needs a validated indoor model from the operator. The best formats are IMDF (Apple) or AIXM/AMDB, plus a pedestrian network with levels, one-way security flows, opening hours and accessibility. Load it into the tables in `db/schema.sql` and serve it through `/api/airports/[iata]/map`. Nothing in the UI or routing code is specific to the demo airport.

---

## Status: what's real and what isn't

| | Status |
|---|---|
| Routing (A\*, floors, step-free, travelators, one-way security) | **Fully functional**, unit-tested |
| Checkpoint recommendation (walk + queue) | **Fully functional** with any wait source |
| Readiness | **Fully functional**; boarding-time estimates are labelled |
| Indoor map, floor switching, route display, manual/QR positioning, walk preview | **Fully functional** (QR camera is simulated) |
| Flight search and details, gate-change detection and notification | **Functional**; demo data now, SITA-ready |
| SITA Flight Status (OAuth2, caching, rate limits, mapping) | **Implemented to the official docs**; needs credentials to run live |
| SITA Weather, Airport/Airline Reference, Duration, Schedule, Historical, Connection, FIDS, Flight Follower | **Implemented to the official docs** (mappers unit-tested against documented examples); need credentials and subscriptions to run live |
| SITA Flight Status Notification / Advance Delay Notification | **Documented, not wired**: they need a public webhook endpoint |
| Boarding pass scan/upload/paste (BCBP) | **Fully functional**, unit-tested; on-device only |
| Phone app shell (device frame on desktop, tab bar, back navigation) | **Fully functional** |
| SITA wait times | **Placeholder adapter**: the API is not public; simulated data until SITA provides the spec |
| OSM Explorer | **Implemented**; tested on a synthetic fixture, as Overpass was unreachable from the build sandbox |
| Demo airport, flights and queues | **Simulated** and always labelled |
| Database | Schema provided; the prototype serves data from code and in-memory caches |
