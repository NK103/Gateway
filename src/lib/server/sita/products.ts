import "server-only";
import { config } from "../config";

/**
 * Every SITA API GATEWAY talks to, with the base URL and OAuth2 token endpoint
 * documented on developer.aero (checked December 2026).
 *
 * Each product is a separate subscription on developer.aero and has its own
 * token endpoint (`https://sitaopen.api.aero/{product}/oauth/token`). One key
 * pair (SITA_CLIENT_ID / SITA_CLIENT_SECRET) is used for all of them; enable
 * only the products your key is subscribed to with SITA_PRODUCTS.
 *
 * Base URLs can be overridden per product with SITA_<PRODUCT>_BASE_URL, e.g.
 * SITA_WEATHER_BASE_URL — useful for SITA's QA hosts (data-qa.api.aero, …).
 */
export type SitaProductKey =
  | "flifo"
  | "weather"
  | "data"
  | "duration"
  | "connection"
  | "schedule"
  | "historical"
  | "fids"
  | "flightfollower";

export interface SitaProduct {
  key: SitaProductKey;
  name: string;
  /** What GATEWAY uses it for. */
  purpose: string;
  baseUrl: string;
  tokenUrl: string;
  /** Endpoints GATEWAY calls, as documented. */
  endpoints: string[];
  /** Anything in the docs we had to infer. */
  caveat?: string;
}

const TOKEN = (p: string) => `https://sitaopen.api.aero/${p}/oauth/token`;

function env(name: string) {
  const v = process.env[name];
  return v && v.trim() ? v.trim().replace(/\/$/, "") : undefined;
}

interface Def extends Omit<SitaProduct, "baseUrl" | "tokenUrl"> {
  defaultBase: string;
  tokenPath: string;
}

const DEFS: Def[] = [
  {
    key: "flifo",
    name: "SITA Flight Status API",
    purpose: "Live status, gate, terminal, delays and gate changes for your flight; airport departure boards",
    defaultBase: "https://sitaopen.api.aero/flifo",
    tokenPath: "flifo",
    endpoints: ["/flightinfo/v2/flights/airline/{airline}/flightNumber/{flightNumber}", "/flightinfo/v2/flights/airport/{airport}/direction/{A|D}"],
  },
  {
    key: "weather",
    name: "SITA Weather API",
    purpose: "Current weather and forecast at your origin and destination",
    defaultBase: "https://weather.api.aero/weather",
    tokenPath: "weather",
    endpoints: ["/v2/combined/{airport}"],
    caveat: "The token endpoint is on sitaopen.api.aero/weather; the documented example call uses weather.api.aero.",
  },
  {
    key: "data",
    name: "SITA Airport & Airline Reference APIs",
    purpose: "Airport names, cities, time zones and coordinates; airline names; great-circle distance",
    defaultBase: "https://sitaopen.api.aero/data",
    tokenPath: "data",
    endpoints: ["/v3/airports/{code}", "/v3/airports/distance/{from}/{to}", "/v1/airlines/{code}"],
  },
  {
    key: "duration",
    name: "SITA Flight Duration API",
    purpose: "Typical flight time on your route (average, min/max, percentiles)",
    defaultBase: "https://sitaopen.api.aero/duration",
    tokenPath: "duration",
    endpoints: ["/v2/{from}/{to}/{airline}?showMinMax=true&showPercentiles=true"],
  },
  {
    key: "connection",
    name: "SITA Flight Connection API",
    purpose: "Alternative flights on your route if you are delayed or miss your flight",
    defaultBase: "https://sitaopen.api.aero/connection",
    tokenPath: "connection",
    endpoints: ["/v1/routes/{departure}/{arrival}?preferredDate=&preferredTime=&timeRange=&limit="],
  },
  {
    key: "schedule",
    name: "SITA Flight Schedule API",
    purpose: "Published schedule: days of operation, aircraft type, terminals, meal service",
    defaultBase: "https://sitaopen.api.aero/schedule",
    tokenPath: "schedule",
    endpoints: ["/v1/airline/{airline}/flightNumber/{flightNumber}/departure/{airport}?operationDateFrom="],
  },
  {
    key: "historical",
    name: "SITA Historical Flight Status API",
    purpose: "How punctual your flight has been on recent days",
    defaultBase: "https://sitaopen.api.aero/historical",
    tokenPath: "historical",
    endpoints: ["/v2/flights/airport/{airport}/airline/{airline}/flightNumber/{flightNumber}/direction/D?operationDate="],
  },
  {
    key: "fids",
    name: "SITA Flight Information Display API",
    purpose: "Airport departure and arrival boards",
    defaultBase: "https://sitaopen.api.aero/fids",
    tokenPath: "fids",
    endpoints: ["/v1/{airport}/{A|D}"],
  },
  {
    key: "flightfollower",
    name: "SITA Flight Follower API",
    purpose: "A map image of your flight's progress once airborne",
    defaultBase: "https://sitaopen.api.aero/flightfollower",
    tokenPath: "flightfollower",
    endpoints: ["/v1/{departure}/{arrival}/{airline}/{flightNumber}?imgWidth=&imgLength=&imgType=gif&base64=true"],
    caveat: "The documentation shows a placeholder host; the base URL is inferred from the token endpoint.",
  },
];

const ALL = DEFS.map((d) => d.key);

/** Products enabled via SITA_PRODUCTS (comma-separated). Default: all. */
export function enabledProducts(): Set<SitaProductKey> {
  const raw = env("SITA_PRODUCTS");
  if (!raw) return new Set(ALL);
  return new Set(raw.split(",").map((s) => s.trim().toLowerCase()).filter((s): s is SitaProductKey => (ALL as string[]).includes(s)));
}

export function product(key: SitaProductKey): SitaProduct {
  const d = DEFS.find((x) => x.key === key)!;
  const envKey = `SITA_${key.toUpperCase()}_BASE_URL`;
  const baseUrl = key === "flifo" ? config.sita.baseUrl : env(envKey) ?? d.defaultBase;
  const tokenUrl = key === "flifo" ? config.sita.tokenUrl ?? `${config.sita.baseUrl}/oauth/token` : env(`SITA_${key.toUpperCase()}_TOKEN_URL`) ?? TOKEN(d.tokenPath);
  return { key, name: d.name, purpose: d.purpose, endpoints: d.endpoints, caveat: d.caveat, baseUrl, tokenUrl };
}

export function allProducts(): SitaProduct[] {
  return ALL.map(product);
}
