import { getOsmAirport } from "@/lib/server/osm/overpass";
import { UpstreamError } from "@/lib/server/http";
import { jsonError, jsonOk } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** GET /api/osm/ZRH — OSM airport features + data-quality report (cached). */
export async function GET(_req: Request, { params }: { params: Promise<{ iata: string }> }) {
  const { iata } = await params;
  if (!/^[A-Za-z]{3}$/.test(iata)) return jsonError("Invalid IATA code", 400);
  try {
    const r = await getOsmAirport(iata);
    return jsonOk(
      {
        data: r.data,
        meta: {
          source: r.fromCache ? "cached" : "live",
          provider: "OpenStreetMap via Overpass API",
          fetchedAt: r.cachedAt.toISOString(),
          stale: r.stale,
          note: "Community-maintained OpenStreetMap data. Not official airport data and not used for routing.",
        },
      },
      3600,
    );
  } catch (e) {
    const status = e instanceof UpstreamError && e.status ? e.status : 502;
    return jsonError(
      e instanceof UpstreamError ? e.message : "Could not load OpenStreetMap data.",
      status === 400 || status === 429 ? status : 502,
    );
  }
}
