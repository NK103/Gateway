import { demoAirportMap } from "@/lib/airport/demo-airport";
import { jsonError, jsonOk } from "@/lib/server/respond";
import type { Envelope, AirportMap } from "@/lib/types";

/**
 * GET /api/airports/GWY/map — routable indoor map (graph + floor plan).
 * Only the demo airport has a validated routing graph. Real airports need
 * official indoor data (see README → "Official airport data").
 */
export async function GET(_req: Request, { params }: { params: Promise<{ iata: string }> }) {
  const { iata } = await params;
  if (iata.toUpperCase() !== "GWY") {
    return jsonError(`No routable indoor map is available for ${iata.toUpperCase()}. Explore its OpenStreetMap data instead.`, 404);
  }
  const body: Envelope<AirportMap> = {
    data: demoAirportMap,
    meta: { source: "demo", provider: "GATEWAY demo airport", fetchedAt: new Date().toISOString(), note: demoAirportMap.dataNotice },
  };
  return jsonOk(body, 300);
}
