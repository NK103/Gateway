import { searchFlights } from "@/lib/server/services/flights";
import { jsonError, jsonOk } from "@/lib/server/respond";

export const dynamic = "force-dynamic";

/** GET /api/flights?q=… — search by flight number, airline, destination or gate. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  if (q.length > 64) return jsonError("Query too long", 400);
  try {
    return jsonOk(await searchFlights(q));
  } catch (e) {
    return jsonError((e as Error).message, 502);
  }
}
