import "server-only";
import type { WaitTimes } from "../../types";
import { config } from "../config";
import { NotConfiguredError } from "../http";

/**
 * SITA security wait-time integration — PLACEHOLDER ADAPTER.
 *
 * As of Dec 2026 the public developer.aero API catalog does not list a
 * queue / wait-time API (only Flight Information, Airport/Airline Reference,
 * FIDS, Weather, Baggage, Flex and Service Management products). SITA's
 * queue-measurement products are sold to airports, and access + schema must
 * be obtained from SITA directly.
 *
 * We therefore DO NOT guess endpoints or response fields here. To connect:
 *   1. Obtain the API specification and credentials from SITA.
 *   2. Set SITA_WAITTIME_API_URL (and credentials if they differ).
 *   3. Implement `fetchSitaWaitTimes` below with the documented path and map
 *      the response into `WaitTimes` (see src/lib/types.ts). Auth can reuse
 *      `sitaGet` (OAuth2 client credentials) if the product uses it.
 *
 * Until then GATEWAY serves clearly labelled simulated queue times.
 */
export function sitaWaitTimesConfigured(): boolean {
  return Boolean(config.sita.waitTimeBaseUrl && config.sita.clientId && config.sita.clientSecret);
}

export async function fetchSitaWaitTimes(airportIata: string): Promise<WaitTimes> {
  void airportIata;
  throw new NotConfiguredError(
    "SITA wait-time adapter not implemented: the API is not published in the public developer.aero catalog. See docs/SITA_INTEGRATION.md.",
  );
}
