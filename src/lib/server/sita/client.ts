import "server-only";
import { config } from "../config";
import { fetchWithTimeout, UpstreamError } from "../http";
import { getAccessToken, invalidateToken } from "./oauth";

/**
 * Authenticated GET against a SITA API with rate-limit awareness.
 *
 * Rate limiting per developer.aero §2.1.5: responses carry
 * X-RateLimit-Limit / -Remaining / -Policy / -Reset; once exceeded a
 * `retry-after` header gives the epoch timestamp at which the window resets.
 */
let blockedUntil = 0;
export const rateLimitState = { remaining: null as number | null, limit: null as number | null };

export async function sitaGet<T>(path: string, baseUrl = config.sita.baseUrl): Promise<T> {
  if (Date.now() < blockedUntil) {
    throw new UpstreamError("SITA rate limit reached — serving cache until the window resets", 429, Math.ceil((blockedUntil - Date.now()) / 1000));
  }
  const url = `${baseUrl}${path}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getAccessToken(baseUrl);
    const res = await fetchWithTimeout(url, {
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
      timeoutMs: config.sita.timeoutMs,
    });
    const rem = res.headers.get("x-ratelimit-remaining");
    const lim = res.headers.get("x-ratelimit-limit");
    if (rem) rateLimitState.remaining = Number(rem);
    if (lim) rateLimitState.limit = Number(lim);

    if (res.status === 401 && attempt === 0) {
      invalidateToken(baseUrl);
      continue;
    }
    if (res.status === 429) {
      const ra = Number(res.headers.get("retry-after"));
      // Documented as an epoch timestamp; tolerate seconds-delta as well.
      blockedUntil = ra > 1e9 ? (ra > 1e12 ? ra : ra * 1000) : Date.now() + (ra || 60) * 1000;
      throw new UpstreamError("SITA rate limit exceeded", 429, Math.ceil((blockedUntil - Date.now()) / 1000));
    }
    if (!res.ok) {
      let body: unknown;
      try {
        body = await res.json();
      } catch {
        body = undefined;
      }
      throw new UpstreamError(`SITA request failed (${res.status})`, res.status, undefined, body);
    }
    return (await res.json()) as T;
  }
  throw new UpstreamError("SITA authentication failed", 401);
}
