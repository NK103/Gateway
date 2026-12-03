import { getWeather } from "@/lib/server/services/insights";
import { jsonError, jsonOk } from "@/lib/server/respond";

export const dynamic = "force-dynamic";

/** GET /api/weather/MUC — current weather + forecast (SITA Weather API or simulated for the demo). */
export async function GET(_req: Request, { params }: { params: Promise<{ iata: string }> }) {
  const { iata } = await params;
  if (!/^[A-Za-z]{3,4}$/.test(iata)) return jsonError("Invalid airport code", 400);
  const s = await getWeather(iata);
  return s.ok ? jsonOk(s) : jsonError(s.error, 502);
}
