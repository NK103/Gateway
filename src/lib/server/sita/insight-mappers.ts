/**
 * Pure mappers from SITA API responses (as documented on developer.aero,
 * December 2026) to GATEWAY's client-safe insight types. No I/O here — unit-tested.
 */
import type {
  AirlineInfo,
  AirportInfo,
  BoardRow,
  ConnectionOption,
  DurationStats,
  FlightHistory,
  HistoryDay,
  ScheduleInfo,
  Weather,
  WeatherKind,
} from "../../insights";

const num = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : null;
};

// --- Weather API: /weather/v2/combined/{location} ---------------------------
// Top level: duration, lengthUnit, temperatureScale, currentWeather{…}, weatherForecast[…]
// All values are strings.
export interface SitaWeatherResponse {
  temperatureScale?: string;
  lengthUnit?: string;
  currentWeather?: {
    feelsLikeTemperature?: string;
    icon?: string;
    localDateTime?: string;
    location?: string;
    phrase?: string;
    relativeHumidity?: string;
    temperature?: string;
    visibility?: string;
    windDirection?: string;
    windSpeed?: string;
  };
  weatherForecast?: {
    dayName?: string;
    forecastDate?: string;
    highTemperatureValue?: string;
    lowTemperatureValue?: string;
    phrase?: string;
    probabilityOfPrecip?: string;
  }[];
}

export function weatherKind(phrase = "", night = false): WeatherKind {
  const p = phrase.toLowerCase();
  if (/thunder|t-storm|storm/.test(p)) return "storm";
  if (/snow|sleet|flurr|ice|wintry/.test(p)) return "snow";
  if (/rain|shower|drizzle/.test(p)) return "rain";
  if (/fog|mist|haze|smoke|dust/.test(p)) return "fog";
  if (/wind|breez|gust/.test(p)) return "wind";
  if (/partly|mostly sunny|mostly clear|intermittent|some clouds|few clouds/.test(p)) return "partly";
  if (/cloud|overcast|dreary/.test(p)) return "cloudy";
  if (/sun|clear|fair/.test(p)) return night ? "night" : "clear";
  return "partly";
}

export function mapWeather(res: SitaWeatherResponse, location: string): Weather {
  const fahrenheit = (res.temperatureScale ?? "C").toUpperCase().startsWith("F");
  const imperial = /^MI/i.test(res.lengthUnit ?? "");
  const t = (v: unknown) => {
    const n = num(v);
    return n == null ? null : Math.round(fahrenheit ? ((n - 32) * 5) / 9 : n);
  };
  const d = (v: unknown) => {
    const n = num(v);
    return n == null ? null : Math.round(imperial ? n * 1.609 : n);
  };
  const c = res.currentWeather;
  return {
    location,
    current: c
      ? {
          temperatureC: t(c.temperature),
          feelsLikeC: t(c.feelsLikeTemperature),
          phrase: c.phrase ?? "",
          kind: weatherKind(c.phrase),
          humidityPct: num(c.relativeHumidity),
          windKph: d(c.windSpeed),
          windDirection: c.windDirection ?? null,
          visibilityKm: d(c.visibility),
          localTime: c.localDateTime ?? null,
        }
      : null,
    forecast: (res.weatherForecast ?? []).map((f) => ({
      date: (f.forecastDate ?? "").slice(0, 10),
      dayName: f.dayName ?? "",
      highC: t(f.highTemperatureValue),
      lowC: t(f.lowTemperatureValue),
      phrase: f.phrase ?? "",
      kind: weatherKind(f.phrase),
      precipPct: num(f.probabilityOfPrecip),
    })),
  };
}

// --- Airport Reference API: /data/v3/airports/{code} --------------------------
export interface SitaAirportRef {
  iataCode?: string;
  icaoCode?: string;
  name?: string;
  city?: string;
  country?: string;
  countryCode?: string;
  timezone?: string;
  latitude?: number | string;
  longitude?: number | string;
}
export interface SitaAirportsResponse {
  success?: boolean;
  airports?: SitaAirportRef[];
  distance?: number | string;
  units?: string;
}

export function mapAirport(res: SitaAirportsResponse, code: string): AirportInfo | null {
  const list = res.airports ?? [];
  const a = list.find((x) => x.iataCode?.toUpperCase() === code.toUpperCase() || x.icaoCode?.toUpperCase() === code.toUpperCase()) ?? list[0];
  if (!a || !a.name) return null;
  return {
    iata: a.iataCode ?? code.toUpperCase(),
    icao: a.icaoCode ?? null,
    name: a.name,
    city: a.city ?? a.name,
    country: a.country ?? null,
    countryCode: a.countryCode ?? null,
    timezone: a.timezone ?? null,
    lat: num(a.latitude),
    lon: num(a.longitude),
  };
}

/** /data/v3/airports/distance/{a}/{b} → km. `units` may be "KM", "MI" or "NM". */
export function mapDistanceKm(res: SitaAirportsResponse): number | null {
  const d = num(res.distance);
  if (d == null) return null;
  const u = (res.units ?? "KM").toUpperCase();
  return Math.round(u.startsWith("MI") ? d * 1.609344 : u.startsWith("N") ? d * 1.852 : d);
}

// --- Airline Reference API: /data/v1/airlines/{code} --------------------------
export interface SitaAirlinesResponse {
  success?: boolean;
  airlines?: { name?: string; iataCode?: string; icaoCode?: string; alias?: string; country?: string }[];
}
export function mapAirline(res: SitaAirlinesResponse, code: string): AirlineInfo | null {
  const a = res.airlines?.find((x) => x.iataCode === code.toUpperCase() || x.icaoCode === code.toUpperCase()) ?? res.airlines?.[0];
  if (!a?.name) return null;
  return { iata: a.iataCode ?? code.toUpperCase(), icao: a.icaoCode ?? null, name: a.name, country: a.country ?? null };
}

// --- Flight Duration API: /duration/v2/{from}/{to}[/{airline}] -----------------
export interface SitaDurationResponse {
  originAirport?: string;
  destinationAirport?: string;
  stats?: {
    airline?: string | null;
    average?: number | string;
    min?: number | string;
    max?: number | string;
    percentiles?: Record<string, number | string>;
    estimated?: boolean;
  }[];
}
export function mapDuration(res: SitaDurationResponse, airline?: string): DurationStats | null {
  const stats = res.stats ?? [];
  const s = stats.find((x) => airline && x.airline?.toUpperCase() === airline.toUpperCase()) ?? stats.find((x) => !x.airline) ?? stats[0];
  const avg = num(s?.average);
  if (!s || avg == null) return null;
  const p = s.percentiles ?? {};
  return {
    from: res.originAirport ?? "",
    to: res.destinationAirport ?? "",
    airline: s.airline ?? null,
    averageMin: Math.round(avg),
    minMin: num(s.min),
    maxMin: num(s.max),
    p25: num(p["25"]),
    p75: num(p["75"]),
    p95: num(p["95"]),
    estimated: Boolean(s.estimated),
  };
}

// --- Flight Connection API: /connection/v1/routes/{dep}/{arr} -----------------
export interface SitaConnectionResponse {
  matchedRoutes?: number;
  routes?: {
    stops?: number;
    route?: string;
    totalJourneyTimeMinutes?: number | string;
    flights?: {
      airlineCode?: string;
      flightNumber?: string;
      scheduleDeparture?: string;
      estimatedDeparture?: string;
      scheduleArrival?: string;
      departure?: { iataCode?: string };
      arrival?: { iataCode?: string };
      duration?: string | number;
      aircraft?: { model?: string; iataCode?: string };
    }[];
  }[];
}
export function mapConnections(res: SitaConnectionResponse): ConnectionOption[] {
  return (res.routes ?? [])
    .map((r) => ({
      route: r.route ?? "",
      stops: r.stops ?? Math.max(0, (r.flights?.length ?? 1) - 1),
      totalMinutes: num(r.totalJourneyTimeMinutes) ?? 0,
      legs: (r.flights ?? []).map((f) => ({
        carrier: f.airlineCode ?? "",
        flightNumber: f.flightNumber ?? "",
        from: f.departure?.iataCode ?? "",
        to: f.arrival?.iataCode ?? "",
        scheduledDeparture: f.scheduleDeparture ?? "",
        scheduledArrival: f.scheduleArrival ?? "",
        estimatedDeparture: f.estimatedDeparture ?? null,
        aircraft: f.aircraft?.model ?? f.aircraft?.iataCode ?? null,
        durationMin: num(f.duration),
      })),
    }))
    .filter((r) => r.legs.length > 0);
}

// --- Flight Schedule API: /schedule/v1/airline/{a}/flightNumber/{n}/departure/{apt}
export interface SitaScheduleResponse {
  schedules?: {
    daysOfOperation?: string[];
    aircraftType?: string;
    passengerDepartureTerminal?: string;
    passengerArrivalTerminal?: string;
    passengerSTD?: string;
    passengerSTA?: string;
    arrivalDayDifference?: number;
    operationBegin?: string;
    operationEnd?: string;
    minimumConnectingTime?: string;
    mealService?: { mealServicePerClass?: { mealService?: string[]; passengerClass?: string; passengerCode?: string }[] };
    marketingCarriers?: unknown;
    legSequenceNumber?: number;
  }[];
}

const CLASS_LABEL: Record<string, string> = {
  FirstClass: "First",
  BusinessClassPremium: "Business",
  BusinessClass: "Business",
  EconomyOrCoach: "Economy",
  EconomyOrCoachDiscounted: "Economy (discounted)",
  PremiumEconomy: "Premium Economy",
};

export function mapSchedule(res: SitaScheduleResponse): ScheduleInfo | null {
  const s = res.schedules?.[0];
  if (!s) return null;
  const meals = new Map<string, string[]>();
  for (const m of s.mealService?.mealServicePerClass ?? []) {
    const label = CLASS_LABEL[m.passengerClass ?? ""] ?? m.passengerClass ?? m.passengerCode ?? "";
    if (!label || meals.has(label)) continue;
    meals.set(label, m.mealService ?? []);
  }
  const terminal = (t?: string) => (t && t !== "0" ? t : null);
  const mc = s.marketingCarriers;
  const codeshares = Array.isArray(mc)
    ? mc.map((c) => (typeof c === "string" ? c : [(c as { airlineDesignator?: string }).airlineDesignator, (c as { flightNumber?: string }).flightNumber].filter(Boolean).join(" "))).filter(Boolean)
    : [];
  return {
    daysOfOperation: s.daysOfOperation ?? [],
    aircraftType: s.aircraftType ?? null,
    departureTerminal: terminal(s.passengerDepartureTerminal),
    arrivalTerminal: terminal(s.passengerArrivalTerminal),
    std: s.passengerSTD ?? null,
    sta: s.passengerSTA ?? null,
    arrivalDayDifference: s.arrivalDayDifference ?? 0,
    operationBegin: s.operationBegin ?? null,
    operationEnd: s.operationEnd ?? null,
    meals: [...meals].map(([cabin, service]) => ({ cabin, service })),
    minimumConnectingTime: s.minimumConnectingTime ?? null,
    codeshares,
  };
}

// --- Historical Flight Status API: /historical/v2/flights/… -------------------
export interface SitaHistoricalResponse {
  flightRecords?: {
    departure?: { scheduled?: string; actual?: string; estimated?: string; status?: string; statusText?: string };
  }[];
}

export function minutesBetween(a?: string | null, b?: string | null) {
  if (!a || !b) return null;
  const d = (Date.parse(b) - Date.parse(a)) / 60_000;
  return Number.isFinite(d) ? Math.round(d) : null;
}

export function historyDay(date: string, res: SitaHistoricalResponse): HistoryDay | null {
  const dep = res.flightRecords?.[0]?.departure;
  if (!dep) return null;
  const cancelled = dep.status === "CX";
  return {
    date,
    scheduled: dep.scheduled ?? null,
    actual: dep.actual ?? null,
    delayMin: cancelled ? null : minutesBetween(dep.scheduled, dep.actual),
    status: dep.statusText ?? dep.status ?? "",
    cancelled,
  };
}

/** On-time = departed within 15 minutes of schedule (the industry convention). */
export function summariseHistory(days: HistoryDay[]): FlightHistory {
  const flown = days.filter((d) => d.delayMin != null);
  const onTime = flown.filter((d) => (d.delayMin ?? 0) <= 15).length;
  const counted = flown.length + days.filter((d) => d.cancelled).length;
  return {
    days,
    onTimePct: counted ? Math.round((onTime / counted) * 100) : null,
    averageDelayMin: flown.length ? Math.round(flown.reduce((s, d) => s + Math.max(0, d.delayMin ?? 0), 0) / flown.length) : null,
  };
}

// --- Flight Information Display API: /fids/v1/{airport}/{A|D} ----------------
export interface SitaFidsResponse {
  flightRecords?: {
    status?: string;
    statusCode?: string;
    airlineName?: string;
    airlineCode?: string;
    flightNumber?: string;
    flight?: string;
    codeShare?: unknown;
    codeSharesAsCodes?: string[];
    originAirportCode?: string;
    originAirportName?: string;
    destinationAirportCode?: string;
    destinationAirportName?: string;
    scheduledDate?: string;
    scheduledTime?: string;
    estimatedDate?: string;
    estimatedTime?: string;
    gate?: string;
    terminal?: string;
    baggage?: string;
  }[];
}

function joinDateTime(date?: string, time?: string) {
  if (!date || !time) return null;
  return `${date}T${time.length === 5 ? time + ":00" : time}`;
}

export function mapFids(res: SitaFidsResponse, direction: "A" | "D"): BoardRow[] {
  return (res.flightRecords ?? [])
    .filter((r) => r.codeShare !== true) // show each physical flight once
    .map((r, i) => {
      const flight = r.flight ?? `${r.airlineCode ?? ""}${r.flightNumber ?? ""}`;
      return {
        id: `${flight}-${r.scheduledDate ?? ""}-${r.scheduledTime ?? i}`,
        flight,
        airline: r.airlineName ?? r.airlineCode ?? "",
        airlineCode: r.airlineCode ?? "",
        city: (direction === "D" ? r.destinationAirportName : r.originAirportName) ?? "",
        airport: (direction === "D" ? r.destinationAirportCode : r.originAirportCode) ?? "",
        scheduled: joinDateTime(r.scheduledDate, r.scheduledTime),
        estimated: joinDateTime(r.estimatedDate, r.estimatedTime),
        gate: r.gate || null,
        terminal: r.terminal || null,
        baggage: r.baggage || null,
        status: r.status ?? "",
        statusCode: r.statusCode ?? "",
        codeshares: r.codeSharesAsCodes ?? [],
      };
    });
}
