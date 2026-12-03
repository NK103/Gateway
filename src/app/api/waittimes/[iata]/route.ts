import { getWaitTimes } from "@/lib/server/services/wait-times";
import { jsonError, jsonOk } from "@/lib/server/respond";

export const dynamic = "force-dynamic";

/** GET /api/waittimes/GWY — security checkpoint queue times. */
export async function GET(_req: Request, { params }: { params: Promise<{ iata: string }> }) {
  const { iata } = await params;
  if (!/^[A-Za-z]{3}$/.test(iata)) return jsonError("Invalid IATA code", 400);
  try {
    return jsonOk(await getWaitTimes(iata));
  } catch (e) {
    return jsonError((e as Error).message, 502);
  }
}
