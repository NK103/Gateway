import "server-only";
import type { Envelope, Flight } from "../../types";
import { cached } from "../cache";
import { config, useLiveFlights } from "../config";
import { UpstreamError } from "../http";
import { demoFlight, demoFlights } from "../providers/demo-flights";
import { sitaGet } from "../sita/client";
import { mapSitaFlight, parseFlightNumber, pickRelevant, type SitaFlightResponse } from "../sita/flight-status";

const SITA_PROVIDER = "SITA Flight Status API";
const DEMO_PROVIDER = "GATEWAY demo data";
const FLIGHT_TTL_MS = 60_000; // flight status changes slowly; poll-friendly
const BOARD_TTL_MS = 120_000;

const demoNote = () =>
  config.dataMode === "demo"
    ? "Demo mode is enabled (GATEWAY_DATA_MODE=demo). Flights are simulated."
    : "SITA credentials are not configured. Flights are simulated for the demo airport GWY.";

export class FlightLookupError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
  }
}

export async function getFlight(query: string, operationDate?: string): Promise<Envelope<Flight | null>> {
  const parsed = parseFlightNumber(query);
  if (!parsed) throw new FlightLookupError("Enter a flight number like LH1234.", 400);

  if (!useLiveFlights()) {
    return {
      data: demoFlight(parsed.airline + parsed.number),
      meta: { source: "demo", provider: DEMO_PROVIDER, fetchedAt: new Date().toISOString(), note: demoNote() },
    };
  }

  const qs = operationDate ? `?operationDate=${encodeURIComponent(operationDate)}` : "";
  const path = `/flightinfo/v2/flights/airline/${encodeURIComponent(parsed.airline)}/flightNumber/${encodeURIComponent(parsed.number)}${qs}`;
  try {
    const res = await cached(`sita:flight:${path}`, FLIGHT_TTL_MS, async () => {
      try {
        return await sitaGet<SitaFlightResponse>(path);
      } catch (e) {
        // 404 = no such flight on that date → cache the empty answer.
        if (e instanceof UpstreamError && e.status === 404) return { flightRecords: [] };
        throw e;
      }
    });
    const flights = (res.value.flightRecords ?? []).map((r) => mapSitaFlight(r, parsed)).filter((f): f is Flight => f !== null);
    return {
      data: pickRelevant(flights),
      meta: {
        source: res.status === "fresh" ? "live" : "cached",
        provider: SITA_PROVIDER,
        fetchedAt: res.storedAt.toISOString(),
        stale: res.status === "stale",
        note: res.status === "stale" ? "SITA is temporarily unavailable — showing the last known data." : undefined,
      },
    };
  } catch (e) {
    const status = e instanceof UpstreamError ? (e.status === 429 ? 429 : 502) : 500;
    throw new FlightLookupError(
      status === 429
        ? "Live flight data is rate-limited right now. Please try again shortly."
        : "Live flight data is unavailable right now. No information is shown rather than guessing.",
      status,
    );
  }
}

/** Departures board for an airport (live) or the demo airport. */
export async function getDepartures(airportIata: string): Promise<Envelope<Flight[]>> {
  const iata = airportIata.toUpperCase();
  if (!useLiveFlights()) {
    return {
      data: iata === "GWY" ? demoFlights() : [],
      meta: { source: "demo", provider: DEMO_PROVIDER, fetchedAt: new Date().toISOString(), note: demoNote() },
    };
  }
  const path = `/flightinfo/v2/flights/airport/${encodeURIComponent(iata)}/direction/D?pastWindow=1&futureWindow=6`;
  const res = await cached(`sita:board:${path}`, BOARD_TTL_MS, () => sitaGet<SitaFlightResponse>(path));
  return {
    data: (res.value.flightRecords ?? []).map((r) => mapSitaFlight(r)).filter((f): f is Flight => f !== null),
    meta: { source: res.status === "fresh" ? "live" : "cached", provider: SITA_PROVIDER, fetchedAt: res.storedAt.toISOString(), stale: res.status === "stale" },
  };
}

/** Free-text search across flight number, destination, airline and gate. */
export async function searchFlights(q: string): Promise<Envelope<Flight[]>> {
  const query = q.trim().toLowerCase().replace(/\s+/g, " ");
  if (!query) return { data: [], meta: { source: useLiveFlights() ? "live" : "demo", provider: useLiveFlights() ? SITA_PROVIDER : DEMO_PROVIDER, fetchedAt: new Date().toISOString() } };

  if (useLiveFlights()) {
    // Live: exact flight-number lookups, or a 3-letter airport departures board.
    if (parseFlightNumber(query) && /\d/.test(query)) {
      const r = await getFlight(query);
      return { data: r.data ? [r.data] : [], meta: r.meta };
    }
    if (/^[a-z]{3}$/i.test(query)) return getDepartures(query);
    return { data: [], meta: { source: "live", provider: SITA_PROVIDER, fetchedAt: new Date().toISOString(), note: "Live search supports flight numbers (LH1234) and airport codes (MUC)." } };
  }

  const compact = query.replace(/[\s-]/g, "");
  const data = demoFlights().filter((f) => {
    const hay = [f.flightNumber, f.displayNumber, f.airline.name, f.destination.iata, f.destination.name, f.destination.city, f.gate ? `gate ${f.gate}` : "", f.gate ?? "", f.origin.iata]
      .join(" ")
      .toLowerCase();
    return hay.includes(query) || f.flightNumber.toLowerCase().includes(compact);
  });
  return { data, meta: { source: "demo", provider: DEMO_PROVIDER, fetchedAt: new Date().toISOString(), note: demoNote() } };
}
