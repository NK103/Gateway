import { getAirline } from "@/lib/server/services/insights";
import { jsonError, jsonOk } from "@/lib/server/respond";

export const dynamic = "force-dynamic";

/** GET /api/reference/airlines/LH — SITA Airline Reference API (or bundled reference data). */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const s = await getAirline(code);
  if (!s.ok) return jsonError(s.error, 502);
  return s.data ? jsonOk(s) : jsonError("Airline not found", 404);
}
