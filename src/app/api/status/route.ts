import { config, sitaConfigured, useLiveFlights } from "@/lib/server/config";
import { rateLimitFor, rateLimitState } from "@/lib/server/sita/client";
import { allProducts, enabledProducts } from "@/lib/server/sita/products";
import { liveFor } from "@/lib/server/services/insights";
import { sitaWaitTimesConfigured } from "@/lib/server/sita/wait-times";
import { jsonOk } from "@/lib/server/respond";

export const dynamic = "force-dynamic";

/** Integration status for the Data Sources screen. Never returns secrets. */
export async function GET() {
  return jsonOk({
    dataMode: config.dataMode,
    flights: {
      provider: useLiveFlights() ? "SITA Flight Status API" : "GATEWAY demo data",
      source: useLiveFlights() ? "live" : "demo",
      credentialsConfigured: sitaConfigured(),
      baseUrl: config.sita.baseUrl,
      rateLimit: rateLimitState,
    },
    waitTimes: {
      provider: sitaWaitTimesConfigured() ? "SITA wait times" : "GATEWAY simulation",
      source: sitaWaitTimesConfigured() && config.dataMode !== "demo" ? "live" : "demo",
      adapterImplemented: false,
    },
    sitaProducts: allProducts().map((p) => ({
      key: p.key,
      name: p.name,
      purpose: p.purpose,
      baseUrl: p.baseUrl,
      endpoints: p.endpoints,
      caveat: p.caveat ?? null,
      enabled: enabledProducts().has(p.key),
      source: liveFor(p.key) ? "live" : "demo",
      rateLimit: rateLimitFor(p.key),
    })),
    maps: {
      routable: ["GWY (demo)"],
      osmExplorer: { overpassUrl: config.osm.overpassUrl, cacheTtlHours: config.osm.cacheTtlHours },
    },
  });
}
