import "server-only";
import type { BoardRow, ConnectionOption, FlightHistory, HistoryDay, ScheduleInfo, Weather, WeatherDay, WeatherKind } from "../../insights";
import type { Flight } from "../../types";
import { distanceKm, referenceAirport } from "../../reference-data";
import { summariseHistory } from "../sita/insight-mappers";
import { demoFlights } from "./demo-flights";

/**
 * Simulated equivalents of the SITA insight APIs, used only when those APIs
 * are not configured. Everything returned here is labelled "Simulated" in the
 * UI. Simulations are only produced for the fictional demo airport (GWY) and
 * its demo flights — never for real flights the user scanned or typed.
 */

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const PHRASES: [WeatherKind, string][] = [
  ["clear", "Sunny"],
  ["partly", "Partly cloudy"],
  ["cloudy", "Cloudy"],
  ["rain", "Showers"],
  ["fog", "Fog"],
  ["snow", "Light snow"],
  ["wind", "Breezy"],
];

/** Plausible-looking, clearly simulated weather. */
export function demoWeather(iata: string, now = new Date()): Weather {
  const ref = referenceAirport(iata);
  const lat = ref?.lat ?? 45;
  const month = now.getUTCMonth();
  // Crude seasonal climate: colder towards the poles and in the local winter.
  const winter = (lat >= 0 ? Math.cos(((month + 0.5) / 12) * 2 * Math.PI) : -Math.cos(((month + 0.5) / 12) * 2 * Math.PI)) * 0.5 + 0.5;
  const base = 31 - Math.abs(lat) * 0.42 - winter * Math.min(Math.abs(lat), 55) * 0.15;
  const days: WeatherDay[] = [];
  for (let i = 0; i < 5; i++) {
    const d = new Date(now.getTime() + i * 86_400_000);
    const rnd = hash(`${iata}:${d.toISOString().slice(0, 10)}`);
    const high = Math.round(base + 3 + rnd() * 5);
    const low = Math.round(high - 5 - rnd() * 4);
    let [kind, phrase] = PHRASES[Math.floor(rnd() * PHRASES.length)];
    if (kind === "snow" && low > 2) [kind, phrase] = ["rain", "Light rain"];
    days.push({
      date: d.toISOString().slice(0, 10),
      dayName: d.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" }),
      highC: high,
      lowC: low,
      phrase,
      kind,
      precipPct: kind === "rain" || kind === "snow" ? Math.round(55 + rnd() * 35) : Math.round(rnd() * 25),
    });
  }
  const r = hash(`${iata}:${now.toISOString().slice(0, 13)}`);
  const t = days[0].lowC! + Math.round((days[0].highC! - days[0].lowC!) * (0.4 + r() * 0.5));
  return {
    location: iata,
    current: {
      temperatureC: t,
      feelsLikeC: t - Math.round(r() * 3),
      phrase: days[0].phrase,
      kind: days[0].kind,
      humidityPct: Math.round(45 + r() * 45),
      windKph: Math.round(5 + r() * 25),
      windDirection: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.floor(r() * 8)],
      visibilityKm: days[0].kind === "fog" ? 1 : 10,
      localTime: null,
    },
    forecast: days,
  };
}

export function isDemoFlight(carrier: string, number: string) {
  const fn = `${carrier}${number}`.toUpperCase();
  return demoFlights().some((f) => f.flightNumber === fn);
}

function findDemo(carrier: string, number: string): Flight | undefined {
  const fn = `${carrier}${number}`.toUpperCase();
  return demoFlights().find((f) => f.flightNumber === fn);
}

/** Block time of a demo flight, from its simulated schedule. */
export function demoDurationMin(carrier: string, number: string): number | null {
  const f = findDemo(carrier, number);
  if (!f?.scheduledArrival) return null;
  return Math.round((Date.parse(f.scheduledArrival) - Date.parse(f.scheduledDeparture)) / 60_000);
}

export function demoSchedule(carrier: string, number: string): ScheduleInfo | null {
  const f = findDemo(carrier, number);
  if (!f) return null;
  const rnd = hash(f.flightNumber);
  const week = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const days = rnd() > 0.35 ? week : week.filter(() => rnd() > 0.3);
  const hhmm = (iso: string) => new Date(iso).toISOString().slice(11, 16).replace(":", "");
  const long = (new Date(f.scheduledArrival ?? f.scheduledDeparture).getTime() - new Date(f.scheduledDeparture).getTime()) / 60_000 > 240;
  return {
    daysOfOperation: days,
    aircraftType: f.aircraft,
    departureTerminal: f.terminal,
    arrivalTerminal: String(1 + Math.floor(rnd() * 2)),
    std: hhmm(f.scheduledDeparture),
    sta: f.scheduledArrival ? hhmm(f.scheduledArrival) : null,
    arrivalDayDifference: 0,
    operationBegin: null,
    operationEnd: null,
    meals: long
      ? [
          { cabin: "Business", service: ["Dinner", "Breakfast"] },
          { cabin: "Economy", service: ["Dinner", "Snack or Brunch"] },
        ]
      : [{ cabin: "Economy", service: ["Snack or Brunch"] }],
    minimumConnectingTime: null,
    codeshares: [],
  };
}

export function demoHistory(carrier: string, number: string, now = new Date()): FlightHistory | null {
  const f = findDemo(carrier, number);
  if (!f) return null;
  const sched = new Date(f.scheduledDeparture);
  const days: HistoryDay[] = [];
  for (let i = 7; i >= 1; i--) {
    const day = new Date(sched.getTime() - i * 86_400_000);
    const rnd = hash(`${f.flightNumber}:${day.toISOString().slice(0, 10)}`);
    const x = rnd();
    const cancelled = x > 0.97;
    const delay = cancelled ? null : x < 0.55 ? Math.round(rnd() * 8) - 3 : x < 0.85 ? Math.round(8 + rnd() * 18) : Math.round(25 + rnd() * 70);
    days.push({
      date: day.toISOString().slice(0, 10),
      scheduled: day.toISOString(),
      actual: delay == null ? null : new Date(day.getTime() + delay * 60_000).toISOString(),
      delayMin: delay,
      status: cancelled ? "Cancelled" : "Departed",
      cancelled,
    });
  }
  void now;
  return summariseHistory(days);
}

/** Simulated alternatives — only for the demo airport's routes. */
export function demoConnections(from: string, to: string, carrier: string, afterIso?: string): ConnectionOption[] {
  if (from !== "GWY") return [];
  const after = afterIso ? new Date(afterIso).getTime() : Date.now();
  const dest = referenceAirport(to);
  const origin = referenceAirport(from);
  const km = (dest && origin && distanceKm(origin, dest)) || 900;
  const dur = Math.round(km / 13 + 30); // ~780 km/h + taxi
  const hubs = ["FRA", "AMS", "LHR", "CDG", "ZRH", "MUC"].filter((h) => h !== to);
  const rnd = hash(`${from}${to}${carrier}`);
  const leg = (c: string, n: string, a: string, b: string, dep: number, minutes: number) => ({
    carrier: c,
    flightNumber: n,
    from: a,
    to: b,
    scheduledDeparture: new Date(dep).toISOString(),
    scheduledArrival: new Date(dep + minutes * 60_000).toISOString(),
    estimatedDeparture: null,
    aircraft: null,
    durationMin: minutes,
  });
  const round = (t: number) => Math.ceil(t / 300_000) * 300_000;
  const t1 = round(after + (150 + rnd() * 90) * 60_000);
  const hub = hubs[Math.floor(rnd() * hubs.length)];
  const t2 = round(after + (70 + rnd() * 40) * 60_000);
  const firstLeg = 60 + Math.round(rnd() * 30);
  const t3 = round(t2 + (firstLeg + 75) * 60_000);
  const second = Math.max(45, dur - 20);
  const t4 = round(after + (300 + rnd() * 120) * 60_000);
  return [
    { route: `${from}-${to}`, stops: 0, totalMinutes: dur, legs: [leg(carrier, String(1000 + Math.floor(rnd() * 8000)), from, to, t1, dur)] },
    {
      route: `${from}-${hub}-${to}`,
      stops: 1,
      totalMinutes: Math.round((t3 + second * 60_000 - t2) / 60_000),
      legs: [leg("LH", String(2000 + Math.floor(rnd() * 900)), from, hub, t2, firstLeg), leg(carrier, String(300 + Math.floor(rnd() * 600)), hub, to, t3, second)],
    },
    { route: `${from}-${to}`, stops: 0, totalMinutes: dur, legs: [leg(carrier, String(1000 + Math.floor(rnd() * 8000)), from, to, t4, dur)] },
  ].sort((a, b) => Date.parse(a.legs[a.legs.length - 1].scheduledArrival) - Date.parse(b.legs[b.legs.length - 1].scheduledArrival));
}

/** Demo FIDS board for GWY. Departures are the demo flights; arrivals are simulated. */
export function demoBoard(direction: "A" | "D"): BoardRow[] {
  const flights = demoFlights();
  if (direction === "D") {
    return flights.map((f) => ({
      id: f.id,
      flight: f.displayNumber.replace(" ", ""),
      airline: f.airline.name,
      airlineCode: f.airline.iata,
      city: f.destination.city ?? f.destination.name,
      airport: f.destination.iata,
      scheduled: f.scheduledDeparture,
      estimated: f.estimatedDeparture,
      gate: f.gate,
      terminal: f.terminal,
      baggage: null,
      status: f.status.text,
      statusCode: f.status.code,
      codeshares: [],
    }));
  }
  // Arrivals: the same airlines flying in, ~1–4 h around now.
  const now = Date.now();
  const belts = ["1", "2", "3", "4", "5"];
  return flights.map((f, i) => {
    const rnd = hash(`arr:${f.flightNumber}`);
    const sched = Math.round((now + (-50 + i * 24 + rnd() * 10) * 60_000) / 300_000) * 300_000;
    const delay = rnd() > 0.7 ? Math.round(rnd() * 35) : 0;
    const eta = sched + delay * 60_000;
    const landed = eta < now;
    const n = String(Number(f.flightNumber.replace(/^\D+/, "")) + 1);
    return {
      id: `arr-${f.airline.iata}${n}`,
      flight: `${f.airline.iata}${n}`,
      airline: f.airline.name,
      airlineCode: f.airline.iata,
      city: f.destination.city ?? f.destination.name,
      airport: f.destination.iata,
      scheduled: new Date(sched).toISOString(),
      estimated: delay ? new Date(eta).toISOString() : null,
      gate: null,
      terminal: "1",
      baggage: landed ? belts[i % belts.length] : null,
      status: landed ? "Landed" : delay >= 15 ? `Delayed ${delay} min` : "On time",
      statusCode: landed ? "LD" : delay >= 15 ? "DL" : "ON",
      codeshares: [],
    };
  }).sort((a, b) => Date.parse(a.scheduled!) - Date.parse(b.scheduled!));
}
