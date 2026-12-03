import "server-only";

/**
 * Server-side configuration. Secrets are read from environment variables only
 * and never leave the server. See .env.example for documentation.
 */
export type DataMode = "auto" | "demo" | "live";

function env(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

export const config = {
  dataMode: (env("GATEWAY_DATA_MODE") as DataMode | undefined) ?? "auto",
  sita: {
    clientId: env("SITA_CLIENT_ID"),
    clientSecret: env("SITA_CLIENT_SECRET"),
    /** Documented base: https://sitaopen.api.aero/flifo (Flight Status API). */
    baseUrl: (env("SITA_API_BASE_URL") ?? "https://sitaopen.api.aero/flifo").replace(/\/$/, ""),
    /** Documented token endpoint: {base}/oauth/token (OAuth2 client credentials). */
    tokenUrl: env("SITA_TOKEN_URL"),
    /** Wait-time API: not in the public developer.aero catalog — see docs/SITA_INTEGRATION.md. */
    waitTimeBaseUrl: env("SITA_WAITTIME_API_URL"),
    timeoutMs: Number(env("SITA_TIMEOUT_MS") ?? 8000),
  },
  osm: {
    overpassUrl: env("OVERPASS_API_URL") ?? "https://overpass-api.de/api/interpreter",
    cacheDir: env("OSM_CACHE_DIR") ?? ".cache/osm",
    cacheTtlHours: Number(env("OSM_CACHE_TTL_HOURS") ?? 168),
    userAgent: env("OSM_USER_AGENT") ?? "GATEWAY-prototype/0.1 (airport navigation demo)",
  },
};

export const sitaConfigured = () => Boolean(config.sita.clientId && config.sita.clientSecret);

/** Whether live flight data should be attempted. */
export const useLiveFlights = () => config.dataMode !== "demo" && sitaConfigured();
