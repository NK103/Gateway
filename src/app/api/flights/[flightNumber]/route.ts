import { FlightLookupError, getFlight } from "@/lib/server/services/flights";
import { jsonError, jsonOk } from "@/lib/server/respond";

export const dynamic = "force-dynamic";

/** GET /api/flights/LH1234?date=yyyy-MM-dd */
export async function GET(req: Request, { params }: { params: Promise<{ flightNumber: string }> }) {
  const { flightNumber } = await params;
  const date = new URL(req.url).searchParams.get("date") ?? undefined;
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return jsonError("date must be yyyy-MM-dd", 400);
  try {
    const res = await getFlight(decodeURIComponent(flightNumber), date);
    if (!res.data) return jsonError(`No flight found for ${flightNumber.toUpperCase()}.`, 404, { meta: res.meta });
    return jsonOk(res);
  } catch (e) {
    if (e instanceof FlightLookupError) return jsonError(e.message, e.status);
    return jsonError("Unexpected error looking up the flight.", 500);
  }
}
