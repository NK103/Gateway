import "server-only";
import type { Envelope, WaitTimes } from "../../types";
import { cached } from "../cache";
import { config } from "../config";
import { demoWaitTimes } from "../providers/demo-wait-times";
import { fetchSitaWaitTimes, sitaWaitTimesConfigured } from "../sita/wait-times";

export async function getWaitTimes(airportIata: string): Promise<Envelope<WaitTimes>> {
  const iata = airportIata.toUpperCase();
  if (config.dataMode !== "demo" && sitaWaitTimesConfigured()) {
    try {
      const res = await cached(`sita:wait:${iata}`, 60_000, () => fetchSitaWaitTimes(iata), 10 * 60_000);
      return {
        data: res.value,
        meta: {
          source: res.status === "fresh" ? "live" : "cached",
          provider: "SITA wait times",
          fetchedAt: res.storedAt.toISOString(),
          stale: res.status === "stale",
        },
      };
    } catch {
      // fall through to simulated data, clearly labelled
    }
  }
  if (iata !== "GWY") {
    return {
      data: { airportIata: iata, checkpoints: [] },
      meta: { source: "demo", provider: "None", fetchedAt: new Date().toISOString(), note: "No security wait-time source is available for this airport." },
    };
  }
  return {
    data: demoWaitTimes(),
    meta: {
      source: "demo",
      provider: "GATEWAY simulation",
      fetchedAt: new Date().toISOString(),
      note: "Simulated queue times. No live wait-time source is connected.",
    },
  };
}
