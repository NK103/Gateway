/**
 * SITA Flight Status API (FlightInfo V2) adapter.
 *
 * Endpoints (developer.aero, "SITA Flight Status API" §2.2.1, checked Dec 2026):
 *   GET /flightinfo/v2/flights/airline/{airlineCode}/flightNumber/{flightNumber}
 *       ?operationDate=yyyy-MM-dd   (local date; default = current UTC date)
 *   GET /flightinfo/v2/flights/airport/{airportCode}/direction/{A|D}
 *       ?operationDate=…&pastWindow=…&futureWindow=…
 *
 * Response: { flightRecords: [ { flightIdentifier, departure, arrival, … } ] }
 * Status codes: Appendix A (ON, DL, BD, FC, GC, DP, CX, …).
 *
 * This file contains no I/O besides `sitaGet`; the mapper is pure and unit-tested.
 */
import type { AirportRef, Flight, FlightStatusCategory } from "../../types";

// --- Native SITA shapes (only the fields we use) ---------------------------

export interface SitaAirport {
  iataCode?: string;
  icaoCode?: string;
  name?: string;
  city?: string;
  cityText?: string;
}

export interface SitaMovement {
  airport?: SitaAirport;
  scheduled?: string;
  estimated?: string;
  actual?: string;
  terminal?: string;
  gate?: string;
  gateRemark?: string;
  gateRemarkText?: string;
  status?: string;
  statusText?: string;
  updates?: { current?: string; previous?: string; received?: string; updatedField?: unknown }[];
}

export interface SitaCarrier {
  iataCode?: string;
  icaoCode?: string;
  name?: string;
  flightNumber?: string;
}

export interface SitaFlightRecord {
  flightIdentifier?: {
    flightId?: string;
    operatingCarrier?: SitaCarrier;
    marketingCarriers?: SitaCarrier[];
    aircraft?: { model?: string; iataCode?: string; icaoCode?: string };
  };
  departure?: SitaMovement;
  arrival?: SitaMovement;
  metadata?: { lastUpdateTime?: string; provider?: string };
  serviceType?: string;
}

export interface SitaFlightResponse {
  flightRecords?: SitaFlightRecord[];
}

// --- Status mapping (Appendix A) --------------------------------------------

const STATUS_MAP: Record<string, FlightStatusCategory> = {
  SC: "scheduled",
  EX: "scheduled",
  GT: "scheduled",
  ON: "on-time",
  DL: "delayed",
  PD: "delayed",
  GG: "boarding",
  BD: "boarding",
  FC: "final-call",
  BC: "gate-closed",
  BO: "gate-closed",
  GC: "gate-closed",
  CL: "gate-closed",
  CO: "gate-closed",
  DP: "departed",
  TX: "departed",
  IA: "departed",
  EN: "departed",
  AP: "departed",
  IR: "departed",
  LN: "departed",
  OG: "departed",
  AR: "departed",
  RG: "delayed",
  CX: "cancelled",
  DE: "cancelled",
  DV: "diverted",
  ID: "diverted",
  AD: "diverted",
  LD: "diverted",
  UN: "unknown",
};

export function mapStatus(code?: string, delayMinutes = 0): FlightStatusCategory {
  const c = (code ?? "").toUpperCase();
  const cat = STATUS_MAP[c] ?? "unknown";
  if ((cat === "scheduled" || cat === "on-time") && delayMinutes >= 15) return "delayed";
  return cat;
}

// --- Helpers ----------------------------------------------------------------

/** Split "LH1234" / "lh 1234" / "LH-1234" into airline + number. */
export function parseFlightNumber(input: string): { airline: string; number: string } | null {
  const m = input.trim().toUpperCase().replace(/[\s-]/g, "").match(/^([A-Z0-9]{2}[A-Z]?)(\d{1,4}[A-Z]?)$/);
  if (!m) return null;
  let airline = m[1];
  let number = m[2];
  // "LH1234": regex may greedily take a 3rd char that is a digit — fix up.
  if (airline.length === 3 && /\d$/.test(airline)) {
    number = airline[2] + number;
    airline = airline.slice(0, 2);
  }
  return { airline, number: number.replace(/^0+(?=\d)/, "") };
}

function minutesBetween(a?: string | null, b?: string | null): number {
  if (!a || !b) return 0;
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60_000);
}

/** Parse "Boarding at 21:00" from gateRemarkText into an ISO time on the departure date (same offset). */
export function boardingFromRemark(remark: string | undefined, scheduled: string | undefined): string | null {
  if (!remark || !scheduled) return null;
  const m = remark.match(/board\w*\s+(?:at|from)?\s*(\d{1,2})[:.](\d{2})/i);
  if (!m) return null;
  const off = scheduled.match(/([+-]\d{2}:\d{2}|Z)$/)?.[1] ?? "Z";
  const date = scheduled.slice(0, 10);
  const hh = m[1].padStart(2, "0");
  let iso = `${date}T${hh}:${m[2]}:00${off}`;
  // Boarding after departure clock time → previous day (e.g. 23:40 boarding for 00:15 departure).
  if (new Date(iso).getTime() > new Date(scheduled).getTime()) {
    const d = new Date(new Date(iso).getTime() - 86_400_000);
    iso = `${d.toISOString().slice(0, 10)}T${hh}:${m[2]}:00${off}`;
  }
  return iso;
}

function airportRef(a?: SitaAirport): AirportRef {
  return {
    iata: a?.iataCode ?? a?.icaoCode ?? "—",
    name: a?.name ?? a?.iataCode ?? "Unknown airport",
    city: a?.cityText ?? a?.city ?? "",
  };
}

function gateChangesFrom(m?: SitaMovement): Flight["gateChanges"] {
  const out: Flight["gateChanges"] = [];
  for (const u of m?.updates ?? []) {
    const field = typeof u.updatedField === "string" ? u.updatedField : JSON.stringify(u.updatedField ?? "");
    if (/gate/i.test(field) && !/remark|slot/i.test(field)) {
      out.push({ from: u.previous ?? null, to: u.current ?? null, at: u.received ?? new Date().toISOString() });
    }
  }
  return out;
}

/**
 * Map one SITA flight record into GATEWAY's model.
 * `requested` is the marketing flight number the user searched for.
 */
export function mapSitaFlight(rec: SitaFlightRecord, requested?: { airline: string; number: string }): Flight | null {
  const dep = rec.departure;
  if (!dep?.scheduled) return null;
  const op = rec.flightIdentifier?.operatingCarrier;
  const marketing =
    rec.flightIdentifier?.marketingCarriers?.find(
      (c) => requested && (c.iataCode === requested.airline || c.icaoCode === requested.airline) && c.flightNumber === requested.number,
    ) ?? op;
  const carrier = marketing ?? op ?? {};
  const airlineCode = carrier.iataCode ?? carrier.icaoCode ?? requested?.airline ?? "";
  const number = carrier.flightNumber ?? requested?.number ?? "";
  const delay = Math.max(0, minutesBetween(dep.scheduled, dep.estimated ?? dep.actual));
  const boardingRemark = boardingFromRemark(dep.gateRemarkText, dep.estimated ?? dep.scheduled);

  return {
    id: `${airlineCode}${number}-${dep.scheduled.slice(0, 10)}`,
    flightNumber: `${airlineCode}${number}`,
    displayNumber: `${airlineCode} ${number}`,
    airline: { iata: airlineCode, name: carrier.name ?? op?.name ?? airlineCode },
    origin: airportRef(dep.airport),
    destination: airportRef(rec.arrival?.airport),
    terminal: dep.terminal ?? null,
    gate: dep.gate ?? null,
    scheduledDeparture: dep.scheduled,
    estimatedDeparture: dep.estimated ?? null,
    actualDeparture: dep.actual ?? null,
    scheduledArrival: rec.arrival?.scheduled ?? null,
    estimatedArrival: rec.arrival?.estimated ?? null,
    boardingTime: boardingRemark,
    boardingTimeSource: boardingRemark ? "gate-remark" : null,
    status: {
      code: dep.status ?? "UN",
      text: dep.statusText ?? (dep.status ? dep.status : "Status unavailable"),
      category: mapStatus(dep.status, delay),
    },
    delayMinutes: delay,
    gateRemark: dep.gateRemarkText ?? null,
    aircraft: rec.flightIdentifier?.aircraft?.model ?? rec.flightIdentifier?.aircraft?.iataCode ?? null,
    lastUpdated: rec.metadata?.lastUpdateTime ?? new Date().toISOString(),
    gateChanges: gateChangesFrom(dep),
  };
}

/** Choose the most relevant departure among multiple records (multi-leg, codeshares). */
export function pickRelevant(flights: Flight[], now = new Date()): Flight | null {
  if (flights.length === 0) return null;
  const upcoming = flights
    .filter((f) => new Date(f.estimatedDeparture ?? f.scheduledDeparture).getTime() > now.getTime() - 2 * 3600_000)
    .sort((a, b) => new Date(a.scheduledDeparture).getTime() - new Date(b.scheduledDeparture).getTime());
  return upcoming[0] ?? flights[flights.length - 1];
}
