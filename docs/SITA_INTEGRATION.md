# Connecting SITA

GATEWAY talks to SITA only from the server. Credentials never reach the browser.

## What the official docs say (developer.aero, checked 3 Dec 2026)

**SITA Flight Status API 2.2.x** (catalog: *Flight Information → SITA Flight Status API*)

| Item | Value |
|---|---|
| Access | Register at developer.aero with a business email and request access per API. Some APIs are paid. |
| Auth | OAuth2 **client credentials**. Token endpoint `https://sitaopen.api.aero/flifo/oauth/token`. API key = `client_id`, consumer secret = `client_secret`, base64-encoded in `Authorization: Basic …`. Tokens expire after **1 hour**. |
| Calls | `Authorization: Bearer <access_token>` |
| Flight lookup | `GET /flightinfo/v2/flights/airline/{airlineCode}/flightNumber/{flightNumber}?operationDate=yyyy-MM-dd` |
| Airport board | `GET /flightinfo/v2/flights/airport/{airportCode}/direction/{A\|D}` (+ `pastWindow`, `futureWindow`) |
| Response | `flightRecords[]` with `flightIdentifier`, `departure`, `arrival` (`scheduled`, `estimated`, `actual`, `terminal`, `gate`, `gateRemarkText`, `status`, `statusText`, `updates[]`, …) |
| Status codes | Appendix A (`ON`, `DL`, `BD`, `FC`, `GC`, `DP`, `CX`, …), mapped in `mapStatus()` |
| Errors | `{ errors: { error: [{ code, description, invalidParam }] } }` |
| Rate limits | `X-RateLimit-Limit/-Remaining/-Policy/-Reset`; on excess, `retry-after` = epoch time the window resets |

**Security wait times.** The public catalog has **no** wait-time or queue API (current products: Flight Information, Airport/Airline Reference, FIDS, Weather, Baggage, Flex, Service Management). SITA's queue-measurement products are contracted by airports. GATEWAY therefore ships a **placeholder adapter** and does not guess endpoints.

**Wayfinding.** The public catalog has no wayfinding or indoor map API either.

## Setup

1. Create an account at <https://www.developer.aero/> and request access to *SITA Flight Status API*.
2. Put the credentials in `.env.local` (server only):
   ```
   SITA_CLIENT_ID=your-api-key
   SITA_CLIENT_SECRET=your-consumer-secret
   SITA_API_BASE_URL=https://sitaopen.api.aero/flifo
   ```
3. Restart. `/status` and `GET /api/status` should report flights as **Live**.
4. Check it: `curl localhost:3000/api/flights/LH1234`. Look for `meta.source: "live"`.

You don't change any frontend code. The UI consumes `Envelope<Flight>`, the same shape whatever the provider.

## Behaviour

- **Token caching.** One token per product token URL, refreshed 60 s before expiry. Concurrent requests share one refresh. A 401 drops the token and retries once.
- **Response caching.** Flights are cached for 60 s and departure boards for 120 s. If SITA fails, the last answer is served for up to 30 min, marked `cached` with `stale: true`.
- **Rate limits.** A 429 blocks upstream calls until `retry-after`, and cache is served meanwhile.
- **No invention.**
  - If SITA fails and there's no cache, the API returns 502 with a plain message. Demo data is **never** substituted for a real flight lookup.
  - Boarding time comes only from `gateRemarkText` ("Boarding at 21:00"). Otherwise the UI says "Not published" and labels its readiness estimate.

Code: `src/lib/server/sita/oauth.ts`, `client.ts`, `flight-status.ts` (pure mapper, unit-tested), and `src/lib/server/services/flights.ts`.

## To verify with real credentials

These could not be tested without access:
- **Token request.** Docs show a `Basic` header to the token URL; we send a standard `POST` with `grant_type=client_credentials`. Override with `SITA_TOKEN_URL` if SITA gives you a different URL.
- **`updates[].updatedField`.** Its exact shape is "Object" in the docs. The mapper treats any field mentioning `gate` as a gate change, and the client also detects gate changes by comparing polls.

## Adding wait times when SITA provides a spec

1. Set `SITA_WAITTIME_API_URL`.
2. Implement `fetchSitaWaitTimes()` in `src/lib/server/sita/wait-times.ts` with the documented path. Map it to `WaitTimes`: one `CheckpointWait` per checkpoint, `checkpointId` matching `checkpoint.provider_ref`. Reuse `sitaGet()` if the product uses OAuth2.
3. Set `adapterImplemented: true` in `/api/status`.

The route planner already uses whatever waits it gets, so no other change is needed.

---

## All SITA APIs GATEWAY uses

Every product is a separate subscription on developer.aero, with its own OAuth2 token endpoint `https://sitaopen.api.aero/{product}/oauth/token`. The same client-credentials flow, 1-hour tokens, `X-RateLimit-*` headers and `retry-after` epoch apply to all of them. GATEWAY caches tokens per token endpoint and tracks rate limits per product (`src/lib/server/sita/products.ts`, `client.ts`).

| Product | Endpoint(s) GATEWAY calls | Feature in the app | Cache | Without credentials |
|---|---|---|---|---|
| Flight Status (`flifo`) | `/flightinfo/v2/flights/airline/{a}/flightNumber/{n}` | Status, gate, delays, gate changes, readiness | 60 s | Simulated GWY flights |
| Weather (`weather`) | `/weather/v2/combined/{airport}` | Weather at origin and destination, 5-day forecast | 20 min | Simulated weather (demo flights only) |
| Airport Reference (`data`) | `/data/v3/airports/{code}`, `/data/v3/airports/distance/{a}/{b}` | Airport names, cities, time zones, local time, distance | 24 h | Bundled reference table (labelled “Reference”) |
| Airline Reference (`data`) | `/data/v1/airlines/{code}` | Airline name on the pass | 24 h | Bundled reference table |
| Flight Duration (`duration`) | `/duration/v2/{from}/{to}/{airline}?showMinMax=true&showPercentiles=true` | Typical flight time, min/max | 12 h | Estimate from great-circle distance, or demo block time |
| Flight Schedule (`schedule`) | `/schedule/v1/airline/{a}/flightNumber/{n}/departure/{apt}?operationDateFrom=` | Days of operation, terminals, aircraft, meals | 6 h | Simulated for demo flights |
| Historical Flight Status (`historical`) | `/historical/v2/flights/airport/{apt}/airline/{a}/flightNumber/{n}/direction/D?operationDate=` (×7 days) | Punctuality chart, on-time %, average delay | 6 h | Simulated for demo flights |
| Flight Connection (`connection`) | `/connection/v1/routes/{dep}/{arr}?preferredDate=&preferredTime=&timeRange=1440&limit=5` | “If plans change” alternatives (expanded when delayed ≥ 30 min) | 30 min | Simulated for GWY routes only |
| Flight Information Display (`fids`) | `/fids/v1/{airport}/{A\|D}` | Departures/arrivals board for any airport | 2 min | Simulated GWY board |
| Flight Follower (`flightfollower`) | `/flightfollower/v1/{dep}/{arr}/{airline}/{n}?imgWidth=&imgLength=&imgType=gif&base64=true` | Map image of the flight once airborne | 5 min | Progress arc computed from times, labelled as an estimate |

Behaviour shared by all of them:

- **Live failures are never replaced by simulations.** A 4xx/5xx/timeout shows “unavailable” (401/403 → “your key is not subscribed”); a 404 means “no data”, not an error. Expired cache is served as *stale* for up to 30 minutes.
- **Simulations only for the demo airport.** For a real flight (e.g. a scanned AC 834 pass) without credentials, GATEWAY shows the pass and bundled reference facts, and says which SITA API to connect — it does not invent weather, schedules or punctuality.
- **`SITA_PRODUCTS`** limits calls to the products your key is subscribed to.
- **Inferred, to verify with credentials:** the Weather example call uses `weather.api.aero` while its token lives on `sitaopen.api.aero/weather`; the Flight Follower docs show a placeholder host, so its base URL is inferred from the token endpoint. Both can be overridden with `SITA_<PRODUCT>_BASE_URL`.

### Not wired (need a public webhook)

The **Flight Status Notification** (FLIFO subscription) and **Advance Flight Delay Notification** APIs push updates to a callback URL you register. That needs a publicly reachable HTTPS endpoint plus signature verification and persistent subscriptions, which this prototype does not run. The polling flow (30 s for the active flight) covers the same user-facing need; the notification APIs are the right upgrade for production push alerts.

## Boarding passes

Boarding passes are parsed on the device (IATA BCBP, Resolution 792 — `src/lib/bcbp.ts`): passenger name, PNR, route, carrier, flight number, Julian date, cabin, seat, sequence and, when present, conditional items (issue date, frequent-flyer number, baggage allowance, fast track). Barcodes are read with the browser’s `BarcodeDetector` where available and ZXing otherwise, from the camera or an uploaded image. Only the carrier, flight number, date and airports are sent to the server to look up live information; the pass itself stays in `localStorage`.
