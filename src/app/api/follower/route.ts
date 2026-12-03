import { getFollower } from "@/lib/server/services/insights";
import { jsonError, jsonOk } from "@/lib/server/respond";

export const dynamic = "force-dynamic";

/** GET /api/follower?from=GVA&to=LHR&carrier=BA&number=1234 — SITA Flight Follower map image. */
export async function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  const from = (u.get("from") ?? "").toUpperCase();
  const to = (u.get("to") ?? "").toUpperCase();
  const carrier = (u.get("carrier") ?? "").toUpperCase();
  const number = (u.get("number") ?? "").toUpperCase();
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to) || !/^[A-Z0-9]{2,3}$/.test(carrier) || !/^\d{1,4}[A-Z]?$/.test(number)) {
    return jsonError("Invalid parameters", 400);
  }
  const s = await getFollower(from, to, carrier, number);
  return s.ok ? jsonOk(s) : jsonError(s.error, 502);
}
