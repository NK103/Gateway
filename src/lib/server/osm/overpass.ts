import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { buildOverpassQuery, transformOverpass, type OsmAirportData, type OverpassResponse } from "../../osm/transform";
import { config } from "../config";
import { fetchWithTimeout, UpstreamError } from "../http";

/**
 * OSM data retrieval via the Overpass API.
 *
 * Usage policy: the public instance (overpass-api.de) is a shared, donated
 * resource and must not be used as an unrestricted production backend.
 * GATEWAY therefore:
 *   - caches every airport on disk (default 7 days) and in memory,
 *   - allows only one upstream request at a time and at most
 *     MAX_REQUESTS_PER_HOUR per server instance,
 *   - sends an identifying User-Agent.
 * For production, run your own Overpass instance or pre-process an OSM
 * extract (e.g. Geofabrik + osmium) and set OVERPASS_API_URL accordingly.
 */
const MAX_REQUESTS_PER_HOUR = 20;
const requestLog: number[] = [];
const memory = new Map<string, { data: OsmAirportData; at: number }>();
let busy: Promise<unknown> | null = null;

function cacheFile(iata: string) {
  return path.join(process.cwd(), config.osm.cacheDir, `${iata}.json`);
}

async function readDisk(iata: string): Promise<{ data: OsmAirportData; at: number } | null> {
  try {
    const raw = await fs.readFile(cacheFile(iata), "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function writeDisk(iata: string, entry: { data: OsmAirportData; at: number }) {
  try {
    await fs.mkdir(path.dirname(cacheFile(iata)), { recursive: true });
    await fs.writeFile(cacheFile(iata), JSON.stringify(entry));
  } catch {
    // read-only filesystems (serverless) — memory cache still applies
  }
}

export interface OsmResult {
  data: OsmAirportData;
  cachedAt: Date;
  fromCache: boolean;
  stale: boolean;
}

export async function getOsmAirport(iataRaw: string): Promise<OsmResult> {
  const iata = iataRaw.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3);
  if (iata.length !== 3) throw new UpstreamError("Invalid IATA code", 400);
  const ttl = config.osm.cacheTtlHours * 3600_000;

  const mem = memory.get(iata) ?? (await readDisk(iata));
  if (mem && Date.now() - mem.at < ttl) {
    memory.set(iata, mem);
    return { data: mem.data, cachedAt: new Date(mem.at), fromCache: true, stale: false };
  }

  try {
    const data = await fetchFromOverpass(iata);
    const entry = { data, at: Date.now() };
    memory.set(iata, entry);
    await writeDisk(iata, entry);
    return { data, cachedAt: new Date(entry.at), fromCache: false, stale: false };
  } catch (e) {
    if (mem) return { data: mem.data, cachedAt: new Date(mem.at), fromCache: true, stale: true };
    throw e;
  }
}

async function fetchFromOverpass(iata: string): Promise<OsmAirportData> {
  const now = Date.now();
  while (requestLog.length && now - requestLog[0] > 3600_000) requestLog.shift();
  if (requestLog.length >= MAX_REQUESTS_PER_HOUR) {
    throw new UpstreamError("Overpass request budget for this hour is used up", 429);
  }
  // One request at a time (Overpass courtesy).
  while (busy) await busy.catch(() => undefined);
  requestLog.push(now);
  const p = (async () => {
    const res = await fetchWithTimeout(
      config.osm.overpassUrl,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": config.osm.userAgent, Accept: "application/json" },
        body: new URLSearchParams({ data: buildOverpassQuery(iata) }).toString(),
        timeoutMs: 100_000,
      },
      0,
    );
    if (res.status === 429 || res.status === 504) throw new UpstreamError("Overpass is busy — please try again later", res.status);
    if (!res.ok) throw new UpstreamError(`Overpass request failed (${res.status})`, res.status);
    const json = (await res.json()) as OverpassResponse;
    return transformOverpass(iata, json);
  })();
  busy = p;
  try {
    return await p;
  } finally {
    busy = null;
  }
}
