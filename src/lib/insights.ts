/**
 * Client-safe types for the "everything about my trip" data that comes from
 * SITA's reference, weather, schedule, duration, connection, historical, FIDS
 * and flight-follower APIs (or their clearly-labelled demo equivalents).
 */
import type { Envelope } from "./types";

export interface AirportInfo {
  iata: string;
  icao?: string | null;
  name: string;
  city: string;
  country?: string | null;
  countryCode?: string | null;
  timezone?: string | null;
  lat?: number | null;
  lon?: number | null;
}

export interface AirlineInfo {
  iata: string;
  icao?: string | null;
  name: string;
  country?: string | null;
}

export type WeatherKind = "clear" | "partly" | "cloudy" | "rain" | "storm" | "snow" | "fog" | "wind" | "night";

export interface WeatherNow {
  temperatureC: number | null;
  feelsLikeC: number | null;
  phrase: string;
  kind: WeatherKind;
  humidityPct: number | null;
  windKph: number | null;
  windDirection: string | null;
  visibilityKm: number | null;
  localTime: string | null;
}

export interface WeatherDay {
  date: string;
  dayName: string;
  highC: number | null;
  lowC: number | null;
  phrase: string;
  kind: WeatherKind;
  precipPct: number | null;
}

export interface Weather {
  location: string;
  current: WeatherNow | null;
  forecast: WeatherDay[];
}

export interface DurationStats {
  from: string;
  to: string;
  airline: string | null;
  averageMin: number;
  minMin: number | null;
  maxMin: number | null;
  p25: number | null;
  p75: number | null;
  p95: number | null;
  /** true = derived from distance, not from flown data */
  estimated: boolean;
}

export interface ConnectionLeg {
  carrier: string;
  flightNumber: string;
  from: string;
  to: string;
  scheduledDeparture: string;
  scheduledArrival: string;
  estimatedDeparture?: string | null;
  aircraft?: string | null;
  durationMin?: number | null;
}

export interface ConnectionOption {
  route: string;
  stops: number;
  totalMinutes: number;
  legs: ConnectionLeg[];
}

export interface ScheduleInfo {
  daysOfOperation: string[];
  aircraftType: string | null;
  departureTerminal: string | null;
  arrivalTerminal: string | null;
  /** HHMM local */
  std: string | null;
  sta: string | null;
  arrivalDayDifference: number;
  operationBegin: string | null;
  operationEnd: string | null;
  meals: { cabin: string; service: string[] }[];
  minimumConnectingTime: string | null;
  codeshares: string[];
}

export interface HistoryDay {
  date: string;
  scheduled: string | null;
  actual: string | null;
  delayMin: number | null;
  status: string;
  cancelled: boolean;
}

export interface FlightHistory {
  days: HistoryDay[];
  onTimePct: number | null;
  averageDelayMin: number | null;
}

export interface BoardRow {
  id: string;
  flight: string;
  airline: string;
  airlineCode: string;
  /** Other end of the trip (destination for departures, origin for arrivals). */
  city: string;
  airport: string;
  scheduled: string | null;
  estimated: string | null;
  gate: string | null;
  terminal: string | null;
  baggage: string | null;
  status: string;
  statusCode: string;
  codeshares: string[];
}

export interface FollowerImage {
  /** data: URI as returned by SITA (base64 GIF) */
  dataUri: string;
}

/** One section of the aggregated trip insights. */
export type Section<T> = ({ ok: true } & Envelope<T | null>) | { ok: false; error: string; provider: string };

export interface TripInsights {
  origin: Section<AirportInfo>;
  destination: Section<AirportInfo>;
  airline: Section<AirlineInfo>;
  distanceKm: number | null;
  originWeather: Section<Weather>;
  destinationWeather: Section<Weather>;
  duration: Section<DurationStats>;
  schedule: Section<ScheduleInfo>;
  history: Section<FlightHistory>;
  connections: Section<ConnectionOption[]>;
}
