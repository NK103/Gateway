import "server-only";
import type {
  AirlineInfo,
  AirportInfo,
  BoardRow,
  ConnectionOption,
  DurationStats,
  FlightHistory,
  FollowerImage,
  ScheduleInfo,
  Section,
  TripInsights,
  Weather,
} from "../../insights";
import type { Envelope, Provenance } from "../../types";
import { distanceKm, referenceAirline, referenceAirport } from "../../reference-data";
import { cached } from "../cache";
import { config, sitaConfigured } from "../config";
import { NotConfiguredError, UpstreamError } from "../http";
import { sitaGet, sitaGetText } from "../sita/client";
import {
  historyDay,
  mapAirline,
  mapAirport,
  mapConnections,
  mapDistanceKm,
  mapDuration,
  mapFids,
  mapSchedule,
  mapWeather,
  summariseHistory,
  type SitaAirlinesResponse,
  type SitaAirportsResponse,
  type SitaConnectionResponse,
  type SitaDurationResponse,
  type SitaFidsResponse,
  type SitaHistoricalResponse,
  type SitaScheduleResponse,
  type SitaWeatherResponse,
} from "../sita/insight-mappers";
import { enabledProducts, product, type SitaProductKey } from "../sita/products";
import { demoBoard, demoConnections, demoDurationMin, demoHistory, demoSchedule, demoWeather, isDemoFlight } from "../providers/demo-insights";

const MIN = 60_000;
const CODE = /^[A-Z0-9]{2,4}$/;
const enc = encodeURIComponent;

/** Whether a given SITA product should be called live. */
export function liveFor(key: SitaProductKey) {
  return config.dataMode !== "demo" && sitaConfigured() && enabledProducts().has(key);
}

const now = () => new Date().toISOString();
const demoMeta = (provider: string, note: string): Provenance => ({ source: "demo", provider, fetchedAt: now(), note });
const refMeta = (note: string): Provenance => ({ source: "reference", provider: "GATEWAY bundled reference data", fetchedAt: now(), note });
const why = (key: SitaProductKey) =>
  config.dataMode === "demo"
    ? "Demo mode is on (GATEWAY_DATA_MODE=demo)."
    : !sitaConfigured()
      ? `Connect SITA credentials to use the ${product(key).name}.`
      : `${product(key).name} is not enabled in SITA_PRODUCTS.`;

/**
 * Run a live SITA call through the cache. 404 → `null` data (not an error).
 * Live failures are reported as errors — never silently replaced by simulations.
 */
async function liveSection<T>(key: SitaProductKey, cacheKey: string, ttlMs: number, run: () => Promise<T | null>): Promise<Section<T>> {
  const provider = product(key).name;
  try {
    const r = await cached(cacheKey, ttlMs, async () => {
      try {
        return await run();
      } catch (e) {
        if (e instanceof UpstreamError && (e.status === 404 || e.status === 400)) return null;
        throw e;
      }
    });
    return {
      ok: true,
      data: r.value,
      meta: {
        source: r.status === "fresh" ? "live" : "cached",
        provider,
        fetchedAt: r.storedAt.toISOString(),
        stale: r.status === "stale",
        note: r.status === "stale" ? `${provider} is temporarily unavailable — showing the last known data.` : undefined,
      },
    };
  } catch (e) {
    if (e instanceof NotConfiguredError) return { ok: false, error: e.message, provider };
    const status = e instanceof UpstreamError ? e.status : 0;
    return {
      ok: false,
      provider,
      error:
        status === 429
          ? `${provider} is rate-limited right now.`
          : status === 401 || status === 403
            ? `Your SITA key is not subscribed to the ${provider}.`
            : `${provider} is unavailable right now.`,
    };
  }
}

const ok = <T,>(e: Envelope<T | null>): Section<T> => ({ ok: true, ...e });

// --- Airports & airlines ---------------------------------------------------

export async function getAirport(code: string): Promise<Section<AirportInfo>> {
  const c = code.toUpperCase();
  if (!CODE.test(c)) return { ok: false, error: "Invalid airport code", provider: "GATEWAY" };
  if (liveFor("data")) {
    return liveSection("data", `sita:airport:${c}`, 24 * 60 * MIN, async () => mapAirport(await sitaGet<SitaAirportsResponse>(`/v3/airports/${enc(c)}`, "data"), c));
  }
  return ok({ data: referenceAirport(c), meta: refMeta(`Static airport facts bundled with GATEWAY. ${why("data")}`) });
}

export async function getAirline(code: string): Promise<Section<AirlineInfo>> {
  const c = code.toUpperCase();
  if (!CODE.test(c)) return { ok: false, error: "Invalid airline code", provider: "GATEWAY" };
  if (liveFor("data")) {
    return liveSection("data", `sita:airline:${c}`, 24 * 60 * MIN, async () => mapAirline(await sitaGet<SitaAirlinesResponse>(`/v1/airlines/${enc(c)}`, "data"), c));
  }
  return ok({ data: referenceAirline(c), meta: refMeta(`Static airline facts bundled with GATEWAY. ${why("data")}`) });
}

async function getDistance(from: string, to: string, a: AirportInfo | null, b: AirportInfo | null): Promise<number | null> {
  if (liveFor("data")) {
    const s = await liveSection("data", `sita:distance:${from}:${to}`, 24 * 60 * MIN, async () =>
      mapDistanceKm(await sitaGet<SitaAirportsResponse>(`/v3/airports/distance/${enc(from)}/${enc(to)}`, "data")),
    );
    if (s.ok && s.data != null) return s.data;
  }
  return a && b ? distanceKm(a, b) : null;
}

// --- Weather -----------------------------------------------------------------

export async function getWeather(iata: string, allowSimulation = true): Promise<Section<Weather>> {
  const c = iata.toUpperCase();
  if (!CODE.test(c)) return { ok: false, error: "Invalid airport code", provider: "GATEWAY" };
  if (liveFor("weather")) {
    return liveSection("weather", `sita:weather:${c}`, 20 * MIN, async () => mapWeather(await sitaGet<SitaWeatherResponse>(`/v2/combined/${enc(c)}`, "weather"), c));
  }
  if (!allowSimulation) return ok({ data: null, meta: demoMeta("SITA Weather API", why("weather")) });
  return ok({ data: demoWeather(c), meta: demoMeta("GATEWAY simulated weather", `Simulated weather for the demo. ${why("weather")}`) });
}

// --- Duration ------------------------------------------------------------------

export async function getDuration(from: string, to: string, airline: string | undefined, km: number | null, demoNumber?: string): Promise<Section<DurationStats>> {
  if (liveFor("duration")) {
    const path = `/v2/${enc(from)}/${enc(to)}${airline ? `/${enc(airline)}` : ""}?showMinMax=true&showPercentiles=true`;
    return liveSection("duration", `sita:duration:${path}`, 12 * 60 * MIN, async () => mapDuration(await sitaGet<SitaDurationResponse>(path, "duration"), airline));
  }
  const demoMin = airline ? demoDurationMin(airline, demoNumber ?? "") : null;
  if (demoMin != null) {
    return ok({
      data: { from, to, airline: airline ?? null, averageMin: demoMin, minMin: null, maxMin: null, p25: null, p75: null, p95: null, estimated: true },
      meta: demoMeta("GATEWAY demo data", `Simulated block time from the demo schedule. ${why("duration")}`),
    });
  }
  if (km == null) return ok({ data: null, meta: refMeta(why("duration")) });
  // Estimate: ~780 km/h cruise + 30 min for taxi, climb and approach.
  const avg = Math.round(km / 13 + 30);
  return ok({
    data: { from, to, airline: null, averageMin: avg, minMin: null, maxMin: null, p25: null, p75: null, p95: null, estimated: true },
    meta: refMeta(`Estimated from the great-circle distance (${km} km). ${why("duration")}`),
  });
}

// --- Schedule ------------------------------------------------------------------

export async function getSchedule(carrier: string, number: string, from: string, date?: string): Promise<Section<ScheduleInfo>> {
  if (liveFor("schedule")) {
    const qs = date ? `?operationDateFrom=${enc(date)}` : "";
    const path = `/v1/airline/${enc(carrier)}/flightNumber/${enc(number)}/departure/${enc(from)}${qs}`;
    return liveSection("schedule", `sita:schedule:${path}`, 6 * 60 * MIN, async () => mapSchedule(await sitaGet<SitaScheduleResponse>(path, "schedule")));
  }
  const d = demoSchedule(carrier, number);
  return ok({ data: d, meta: demoMeta("GATEWAY demo data", d ? `Simulated schedule. ${why("schedule")}` : why("schedule")) });
}

// --- Historical punctuality -----------------------------------------------------

export async function getHistory(carrier: string, number: string, from: string, date?: string): Promise<Section<FlightHistory>> {
  if (liveFor("historical")) {
    const base = date ? new Date(date + "T12:00:00Z") : new Date();
    const dates = Array.from({ length: 7 }, (_, i) => new Date(base.getTime() - (i + 1) * 86_400_000).toISOString().slice(0, 10)).reverse();
    return liveSection("historical", `sita:history:${carrier}${number}:${from}:${dates[0]}`, 6 * 60 * MIN, async () => {
      const days = await Promise.all(
        dates.map(async (d) => {
          const path = `/v2/flights/airport/${enc(from)}/airline/${enc(carrier)}/flightNumber/${enc(number)}/direction/D?operationDate=${d}`;
          try {
            return historyDay(d, await sitaGet<SitaHistoricalResponse>(path, "historical"));
          } catch (e) {
            if (e instanceof UpstreamError && (e.status === 404 || e.status === 400)) return null;
            throw e;
          }
        }),
      );
      const found = days.filter((x): x is NonNullable<typeof x> => x !== null);
      return found.length ? summariseHistory(found) : null;
    });
  }
  const d = demoHistory(carrier, number);
  return ok({ data: d, meta: demoMeta("GATEWAY demo data", d ? `Simulated history. ${why("historical")}` : why("historical")) });
}

// --- Alternatives (Flight Connection API) -----------------------------------------

export async function getConnections(from: string, to: string, carrier: string, afterIso?: string): Promise<Section<ConnectionOption[]>> {
  if (liveFor("connection")) {
    const after = afterIso ? new Date(afterIso) : new Date();
    const date = after.toISOString().slice(0, 10);
    const time = after.toISOString().slice(11, 16);
    const path = `/v1/routes/${enc(from)}/${enc(to)}?preferredDate=${date}&preferredTime=${enc(time)}&timeRange=1440&limit=5`;
    return liveSection("connection", `sita:conn:${path}`, 30 * MIN, async () => mapConnections(await sitaGet<SitaConnectionResponse>(path, "connection")));
  }
  const list = demoConnections(from, to, carrier, afterIso);
  return ok({ data: list.length ? list : null, meta: demoMeta("GATEWAY demo data", list.length ? `Simulated alternatives — not bookable. ${why("connection")}` : why("connection")) });
}

// --- Boards (FIDS) ----------------------------------------------------------------

export async function getBoard(iata: string, direction: "A" | "D"): Promise<Section<BoardRow[]>> {
  const c = iata.toUpperCase();
  if (!CODE.test(c)) return { ok: false, error: "Invalid airport code", provider: "GATEWAY" };
  if (liveFor("fids")) {
    return liveSection("fids", `sita:fids:${c}:${direction}`, 2 * MIN, async () => mapFids(await sitaGet<SitaFidsResponse>(`/v1/${enc(c)}/${direction}`, "fids"), direction));
  }
  if (c !== "GWY") return ok({ data: null, meta: demoMeta("SITA Flight Information Display API", why("fids")) });
  return ok({ data: demoBoard(direction), meta: demoMeta("GATEWAY demo data", `Simulated board for the demo airport. ${why("fids")}`) });
}

// --- Flight follower ----------------------------------------------------------------

export async function getFollower(from: string, to: string, carrier: string, number: string, size = 480): Promise<Section<FollowerImage>> {
  if (!liveFor("flightfollower")) return ok({ data: null, meta: demoMeta("SITA Flight Follower API", why("flightfollower")) });
  const path = `/v1/${enc(from)}/${enc(to)}/${enc(carrier)}/${enc(number)}?imgWidth=${size}&imgLength=${size}&imgType=gif&base64=true`;
  return liveSection("flightfollower", `sita:follow:${path}`, 5 * MIN, async () => {
    const text = (await sitaGetText(path, "flightfollower")).trim();
    const dataUri = text.startsWith("data:image/") ? text : /^[A-Za-z0-9+/=\s]+$/.test(text) ? `data:image/gif;base64,${text.replace(/\s/g, "")}` : null;
    return dataUri ? { dataUri } : null;
  });
}

// --- Everything for one trip --------------------------------------------------------

export interface TripQuery {
  carrier: string;
  number: string;
  from: string;
  to: string;
  date?: string;
  /** Departure time, used to look for alternatives after it. */
  departure?: string;
}

export async function getTripInsights(q: TripQuery): Promise<TripInsights> {
  const demo = isDemoFlight(q.carrier, q.number);
  const [origin, destination, airline, originWeather, destinationWeather, schedule, history, connections] = await Promise.all([
    getAirport(q.from),
    getAirport(q.to),
    getAirline(q.carrier),
    getWeather(q.from, demo),
    getWeather(q.to, demo),
    getSchedule(q.carrier, q.number, q.from, q.date),
    getHistory(q.carrier, q.number, q.from, q.date),
    getConnections(q.from, q.to, q.carrier, q.departure),
  ]);
  const a = origin.ok ? origin.data : null;
  const b = destination.ok ? destination.data : null;
  const km = await getDistance(q.from, q.to, a, b);
  const duration = await getDuration(q.from, q.to, q.carrier, km, q.number);
  return { origin, destination, airline, distanceKm: km, originWeather, destinationWeather, duration, schedule, history, connections };
}
