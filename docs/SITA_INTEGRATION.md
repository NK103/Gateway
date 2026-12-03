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
