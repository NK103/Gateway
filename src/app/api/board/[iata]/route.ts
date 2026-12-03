import { getBoard } from "@/lib/server/services/insights";
import { jsonError, jsonOk } from "@/lib/server/respond";

export const dynamic = "force-dynamic";

/** GET /api/board/GWY?direction=D|A — departures/arrivals board (SITA FIDS API or demo). */
export async function GET(req: Request, { params }: { params: Promise<{ iata: string }> }) {
  const { iata } = await params;
  const dir = (new URL(req.url).searchParams.get("direction") ?? "D").toUpperCase();
  if (!/^[A-Za-z]{3,4}$/.test(iata)) return jsonError("Invalid airport code", 400);
  if (dir !== "A" && dir !== "D") return jsonError("direction must be A or D", 400);
  const s = await getBoard(iata, dir);
  return s.ok ? jsonOk(s) : jsonError(s.error, 502);
}
