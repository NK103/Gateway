# OpenStreetMap in GATEWAY

## What it's used for

The **Explore** screen (`/explore?iata=ZRH`) shows what OSM knows about real airports: terminals, gates, security, entrances, toilets, food, shops, elevators, escalators, stairs, corridors and rooms. It adds a data-quality report.

OSM data is **displayed, never routed on**. Indoor coverage varies a lot, and a gap in the pedestrian graph would mean wrong directions. Routing runs only on validated graphs (today: the demo airport).

## Pipeline

1. `buildOverpassQuery(iata)` finds `aeroway=aerodrome` + `iata=XXX`, takes its area, and collects:
   - `aeroway=terminal|gate`
   - `indoor=room|area|corridor`
   - `highway=corridor|elevator|steps` and indoor footways
   - `conveying=*`, `entrance=*`
   - relevant `amenity=*` and `shop=*`
   - anything with a security-ish value (tagging varies)
2. `src/lib/server/osm/overpass.ts` fetches it with:
   - disk + memory cache (7 days by default)
   - one request at a time, max 20 upstream calls per hour per instance
   - an identifying User-Agent
3. `transformOverpass()` (`src/lib/osm/transform.ts`, pure and tested) does:
   - normalised categories
   - parsed `level` values (`0;1`, `-1-1`)
   - GeoJSON geometry
   - a quality report with score, counts and plain-language limitations

## Licence and attribution

- OSM data is © OpenStreetMap contributors under the **ODbL**. Attribution is shown on the map and in the panel.
- If you redistribute a derived database (e.g. a cleaned airport graph built from OSM), ODbL share-alike applies to that database.
- The basemap is OpenFreeMap Positron (OpenMapTiles schema). Its attribution is shown too.

## Production

- **Don't** use `overpass-api.de` as a production backend. Run your own Overpass, or pre-process a Geofabrik extract with osmium, and set `OVERPASS_API_URL`.
- Use OSM as a starting point. Validate with the airport operator, or replace it with official indoor data (IMDF / AIXM-AMDB) before enabling routing.

## Known limitations

- Security checkpoints have no single OSM tag, so detection is heuristic.
- Many airports lack `level` tags or connected indoor footways.
- Not verified from the development environment: the build sandbox couldn't reach `overpass-api.de` (connection reset), so the pipeline was tested on a synthetic fixture. Run `/explore` from a normal network to load real data.
