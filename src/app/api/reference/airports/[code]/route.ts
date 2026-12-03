import { getAirport } from "@/lib/server/services/insights";
import { jsonError, jsonOk } from "@/lib/server/respond";

export const dynamic = "force-dynamic";

/** GET /api/reference/airports/MUC — SITA Airport Reference API (or bundled reference data). */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const s = await getAirport(code);
  if (!s.ok) return jsonError(s.error, 502);
  return s.data ? jsonOk(s) : jsonError("Airport not found", 404);
}
