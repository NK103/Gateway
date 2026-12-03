import { getTripInsights } from "@/lib/server/services/insights";
import { jsonError, jsonOk } from "@/lib/server/respond";

export const dynamic = "force-dynamic";

const AIRPORT = /^[A-Z]{3}$/;
const CARRIER = /^[A-Z0-9]{2,3}$/;
const NUMBER = /^\d{1,4}[A-Z]?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * GET /api/insights?carrier=LH&number=1234&from=GWY&to=MUC[&date=yyyy-mm-dd][&departure=ISO]
 * Everything about a trip in one call: airports, airline, weather at both ends,
 * typical duration, schedule, punctuality history and alternatives.
 * Each section carries its own provenance (live / cached / simulated / reference).
 */
export async function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  const carrier = (u.get("carrier") ?? "").toUpperCase();
  const number = (u.get("number") ?? "").toUpperCase().replace(/^0+(?=\d)/, "");
  const from = (u.get("from") ?? "").toUpperCase();
  const to = (u.get("to") ?? "").toUpperCase();
  const date = u.get("date") ?? undefined;
  const departure = u.get("departure") ?? undefined;
  if (!CARRIER.test(carrier) || !NUMBER.test(number)) return jsonError("Invalid flight", 400);
  if (!AIRPORT.test(from) || !AIRPORT.test(to)) return jsonError("Invalid airports", 400);
  if (date && !DATE.test(date)) return jsonError("Invalid date", 400);
  if (departure && Number.isNaN(Date.parse(departure))) return jsonError("Invalid departure", 400);
  return jsonOk(await getTripInsights({ carrier, number, from, to, date, departure }));
}
