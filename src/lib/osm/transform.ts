/**
 * OpenStreetMap → GATEWAY transformation layer.
 *
 * Converts Overpass API JSON (`out tags geom`) into a GeoJSON feature
 * collection with normalised categories and levels, plus a data-quality
 * report. Pure functions — safe to run on server or client and unit-tested.
 *
 * Tagging references (OSM wiki): aeroway=terminal|gate, indoor=* (Simple
 * Indoor Tagging), level=*, highway=elevator|steps|corridor, conveying=*,
 * entrance=*, amenity=*, shop=*.
 */

export type OsmCategory =
  | "terminal"
  | "gate"
  | "security"
  | "entrance"
  | "toilets"
  | "restaurant"
  | "shop"
  | "elevator"
  | "escalator"
  | "stairs"
  | "corridor"
  | "room"
  | "lounge"
  | "information"
  | "other";

export interface OverpassElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  bounds?: { minlat: number; minlon: number; maxlat: number; maxlon: number };
  geometry?: { lat: number; lon: number }[];
  members?: { type: string; role: string; geometry?: { lat: number; lon: number }[] }[];
  tags?: Record<string, string>;
}

export interface OverpassResponse {
  elements: OverpassElement[];
  osm3s?: { timestamp_osm_base?: string };
}

type Position = [number, number];
type Geometry =
  | { type: "Point"; coordinates: Position }
  | { type: "LineString"; coordinates: Position[] }
  | { type: "Polygon"; coordinates: Position[][] };

export interface OsmFeature {
  type: "Feature";
  id: string;
  geometry: Geometry;
  properties: {
    osmId: string;
    category: OsmCategory;
    name: string | null;
    ref: string | null;
    levels: number[];
    indoor: boolean;
  };
}

export interface OsmQualityReport {
  totalFeatures: number;
  byCategory: Partial<Record<OsmCategory, number>>;
  gates: number;
  gatesWithRef: number;
  securityCheckpoints: number;
  indoorFeatures: number;
  withLevel: number;
  levels: number[];
  walkwaySegments: number;
  /** 0–100 heuristic completeness for wayfinding purposes. */
  score: number;
  verdict: "rich" | "partial" | "sparse" | "none";
  routingReady: boolean;
  limitations: string[];
}

export interface OsmAirportData {
  airport: { iata: string; name: string | null; osmId: string | null; center: { lat: number; lon: number } | null };
  features: { type: "FeatureCollection"; features: OsmFeature[] };
  quality: OsmQualityReport;
  osmTimestamp: string | null;
  attribution: string;
}

export const OSM_ATTRIBUTION = "© OpenStreetMap contributors (ODbL)";

export function categorize(tags: Record<string, string>): OsmCategory | null {
  const t = tags;
  if (t.aeroway === "gate") return "gate";
  if (t.aeroway === "terminal" || t.building === "terminal") return "terminal";
  if (Object.values(t).some((v) => /security/i.test(v)) && (t.aeroway || t.amenity || t.indoor || t.airport || t.room)) return "security";
  if (t.highway === "elevator" || (t.elevator === "yes" && !t.highway)) return "elevator";
  if (t.conveying || t.highway === "escalator") return "escalator";
  if (t.highway === "steps" || t.stairs === "yes") return "stairs";
  if (t.amenity === "toilets" || (t.toilets === "yes" && t.indoor)) return "toilets";
  if (["restaurant", "cafe", "fast_food", "bar", "pub", "food_court", "ice_cream"].includes(t.amenity)) return "restaurant";
  if (t.amenity === "lounge" || t.aeroway === "lounge" || (/lounge/i.test(t.name ?? "") && t.indoor)) return "lounge";
  if (t.amenity === "information" || t.tourism === "information") return "information";
  if (t.shop) return "shop";
  if (t.entrance && t.entrance !== "no") return "entrance";
  if (t.indoor === "corridor" || t.highway === "corridor" || (t.highway === "footway" && t.indoor === "yes")) return "corridor";
  if (t.indoor === "room" || t.indoor === "area") return "room";
  if (t.amenity || t.indoor) return "other";
  return null;
}

/** Parse OSM `level` values: "1", "0;1", "-1;0", "0-2", "1.5". */
export function parseLevels(v?: string): number[] {
  if (!v) return [];
  const out = new Set<number>();
  for (const part of v.split(";")) {
    const p = part.trim();
    const range = p.match(/^(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)$/);
    if (range) {
      const a = Number(range[1]);
      const b = Number(range[2]);
      for (let l = Math.min(a, b); l <= Math.max(a, b); l++) out.add(l);
    } else if (/^-?\d+(?:\.\d+)?$/.test(p)) out.add(Number(p));
  }
  return [...out].sort((a, b) => a - b);
}

function toGeometry(el: OverpassElement): Geometry | null {
  if (el.type === "node" && el.lat != null && el.lon != null) return { type: "Point", coordinates: [el.lon, el.lat] };
  if (el.type === "way" && el.geometry && el.geometry.length >= 2) {
    const coords = el.geometry.map((g) => [g.lon, g.lat] as Position);
    const closed = coords.length >= 4 && coords[0][0] === coords[coords.length - 1][0] && coords[0][1] === coords[coords.length - 1][1];
    const tags = el.tags ?? {};
    const isLinear = tags.highway === "footway" || tags.highway === "steps" || (tags.highway === "corridor" && !tags.area) || Boolean(tags.conveying);
    return closed && !isLinear ? { type: "Polygon", coordinates: [coords] } : { type: "LineString", coordinates: coords };
  }
  if (el.type === "relation") {
    const outers = (el.members ?? []).filter((m) => m.role === "outer" && m.geometry && m.geometry.length >= 4);
    const closedOuter = outers.find((m) => {
      const g = m.geometry!;
      return g[0].lat === g[g.length - 1].lat && g[0].lon === g[g.length - 1].lon;
    });
    if (closedOuter) return { type: "Polygon", coordinates: [closedOuter.geometry!.map((g) => [g.lon, g.lat] as Position)] };
    const c = el.center ?? (el.bounds ? { lat: (el.bounds.minlat + el.bounds.maxlat) / 2, lon: (el.bounds.minlon + el.bounds.maxlon) / 2 } : null);
    if (c) return { type: "Point", coordinates: [c.lon, c.lat] };
  }
  return null;
}

export function transformOverpass(iata: string, res: OverpassResponse): OsmAirportData {
  const ap = res.elements.find((e) => e.tags?.aeroway === "aerodrome");
  const features: OsmFeature[] = [];
  const seen = new Set<string>();
  for (const el of res.elements) {
    if (el === ap) continue;
    const tags = el.tags ?? {};
    const category = categorize(tags);
    if (!category) continue;
    const osmId = `${el.type}/${el.id}`;
    if (seen.has(osmId)) continue;
    const geometry = toGeometry(el);
    if (!geometry) continue;
    seen.add(osmId);
    features.push({
      type: "Feature",
      id: osmId,
      geometry,
      properties: {
        osmId,
        category,
        name: tags.name ?? tags["name:en"] ?? null,
        ref: tags.ref ?? null,
        levels: parseLevels(tags.level ?? tags["level:ref"]),
        indoor: Boolean(tags.indoor) || Boolean(tags.level),
      },
    });
  }

  const apCenter = ap?.center ?? (ap?.lat != null && ap?.lon != null ? { lat: ap.lat, lon: ap.lon } : null);

  return {
    airport: {
      iata: iata.toUpperCase(),
      name: ap?.tags?.name ?? ap?.tags?.["name:en"] ?? null,
      osmId: ap ? `${ap.type}/${ap.id}` : null,
      center: apCenter,
    },
    features: { type: "FeatureCollection", features },
    quality: assessQuality(features),
    osmTimestamp: res.osm3s?.timestamp_osm_base ?? null,
    attribution: OSM_ATTRIBUTION,
  };
}

export function assessQuality(features: OsmFeature[]): OsmQualityReport {
  const byCategory: Partial<Record<OsmCategory, number>> = {};
  const levels = new Set<number>();
  let withLevel = 0;
  let indoor = 0;
  for (const f of features) {
    byCategory[f.properties.category] = (byCategory[f.properties.category] ?? 0) + 1;
    if (f.properties.levels.length) {
      withLevel++;
      f.properties.levels.forEach((l) => levels.add(l));
    }
    if (f.properties.indoor) indoor++;
  }
  const gates = byCategory.gate ?? 0;
  const gatesWithRef = features.filter((f) => f.properties.category === "gate" && f.properties.ref).length;
  const security = byCategory.security ?? 0;
  const walkways = features.filter((f) => f.properties.category === "corridor" && f.geometry.type === "LineString").length;
  const vertical = (byCategory.elevator ?? 0) + (byCategory.escalator ?? 0) + (byCategory.stairs ?? 0);
  const total = features.length;

  // Weighted heuristic: what a wayfinding product needs most.
  const s =
    25 * Math.min(1, gates / 10) * (gates ? gatesWithRef / gates : 0) +
    15 * Math.min(1, security / 2) +
    20 * Math.min(1, walkways / 40) +
    15 * (total ? withLevel / total : 0) +
    10 * Math.min(1, vertical / 6) +
    15 * Math.min(1, ((byCategory.toilets ?? 0) + (byCategory.restaurant ?? 0) + (byCategory.shop ?? 0)) / 30);
  const score = Math.round(s);
  const verdict = total === 0 ? "none" : score >= 70 ? "rich" : score >= 35 ? "partial" : "sparse";

  const limitations: string[] = [];
  if (total === 0) limitations.push("No relevant OSM features were found for this airport.");
  if (gates === 0) limitations.push("No gates are mapped.");
  else if (gatesWithRef < gates) limitations.push(`${gates - gatesWithRef} of ${gates} gates have no gate number (ref).`);
  if (security === 0) limitations.push("No security checkpoints are identifiable in OSM tags.");
  if (walkways < 10) limitations.push("Few or no indoor walkways — a connected pedestrian network is not available.");
  if (total > 0 && withLevel / total < 0.5) limitations.push("Many features lack level tags, so floors cannot be separated reliably.");
  limitations.push("OSM is community-maintained and may be outdated or incomplete; it is not an official airport source.");

  return {
    totalFeatures: total,
    byCategory,
    gates,
    gatesWithRef,
    securityCheckpoints: security,
    indoorFeatures: indoor,
    withLevel,
    levels: [...levels].sort((a, b) => a - b),
    walkwaySegments: walkways,
    score,
    verdict,
    // GATEWAY only routes on validated graphs; OSM data is shown, never routed.
    routingReady: false,
    limitations,
  };
}

/** Overpass QL for an airport identified by its IATA code. */
export function buildOverpassQuery(iata: string): string {
  const code = iata.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3);
  return `[out:json][timeout:90][maxsize:134217728];
nwr["aeroway"="aerodrome"]["iata"="${code}"]->.ap;
.ap out tags center;
.ap map_to_area->.a;
(
  nwr(area.a)["aeroway"~"^(terminal|gate)$"];
  nwr(area.a)["indoor"~"^(room|area|corridor)$"];
  nwr(area.a)["highway"~"^(corridor|elevator|steps)$"]["level"];
  way(area.a)["highway"="footway"]["indoor"="yes"];
  nwr(area.a)["conveying"];
  nwr(area.a)["entrance"]["level"];
  node(area.a)["entrance"~"^(main|yes)$"];
  nwr(area.a)["amenity"~"^(toilets|restaurant|cafe|fast_food|bar|pharmacy|lounge|information)$"];
  nwr(area.a)["shop"];
  nwr(area.a)[~"^(aeroway|amenity|indoor|room|airport)$"~"security"];
);
out tags geom qt;`;
}
