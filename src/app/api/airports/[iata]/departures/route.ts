import { getDepartures } from "@/lib/server/services/flights";
import { jsonError, jsonOk } from "@/lib/server/respond";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ iata: string }> }) {
  const { iata } = await params;
  if (!/^[A-Za-z]{3}$/.test(iata)) return jsonError("Invalid IATA code", 400);
  try {
    return jsonOk(await getDepartures(iata));
  } catch (e) {
    return jsonError((e as Error).message, 502);
  }
}
