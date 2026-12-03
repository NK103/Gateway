import { useLiveFlights } from "@/lib/server/config";
import { changeGate } from "@/lib/server/providers/demo-flights";
import { jsonError, jsonOk } from "@/lib/server/respond";

export const dynamic = "force-dynamic";

/** POST /api/demo/gate-change { flightNumber, to? } — demo mode only. */
export async function POST(req: Request) {
  if (useLiveFlights()) return jsonError("Gate changes can only be simulated in demo mode.", 403);
  let body: { flightNumber?: string; to?: string };
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }
  if (!body.flightNumber) return jsonError("flightNumber is required", 400);
  if (body.to && !/^[ABC]\d{1,2}$/.test(body.to)) return jsonError("Unknown gate", 400);
  const f = changeGate(body.flightNumber, body.to);
  if (!f) return jsonError("Unknown demo flight", 404);
  return jsonOk({ data: f, meta: { source: "demo", provider: "GATEWAY demo data", fetchedAt: new Date().toISOString() } });
}
