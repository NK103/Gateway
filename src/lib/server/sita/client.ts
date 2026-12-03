import "server-only";
import { config } from "../config";
import { fetchWithTimeout, NotConfiguredError, UpstreamError } from "../http";
import { getAccessToken, invalidateToken } from "./oauth";
import { enabledProducts, product, type SitaProductKey } from "./products";

/**
 * Authenticated GET against a SITA API with rate-limit awareness.
 *
 * Rate limiting per developer.aero §2.x: responses carry
 * X-RateLimit-Limit / -Remaining / -Policy / -Reset; once exceeded a
 * `retry-after` header gives the epoch timestamp at which the window resets.
 * Limits are tracked per product, since each product is a separate subscription.
 */
interface RateState {
  remaining: number | null;
  limit: number | null;
  blockedUntil: number;
}
const rate = new Map<SitaProductKey, RateState>();
const stateFor = (k: SitaProductKey) => {
  let s = rate.get(k);
  if (!s) rate.set(k, (s = { remaining: null, limit: null, blockedUntil: 0 }));
  return s;
};

/** Flight Status rate limit (kept for backwards compatibility). */
export const rateLimitState = {
  get remaining() {
    return stateFor("flifo").remaining;
  },
  get limit() {
    return stateFor("flifo").limit;
  },
  toJSON() {
    return { remaining: this.remaining, limit: this.limit };
  },
};

export function rateLimitFor(k: SitaProductKey) {
  const s = stateFor(k);
  return { remaining: s.remaining, limit: s.limit, blockedForSec: s.blockedUntil > Date.now() ? Math.ceil((s.blockedUntil - Date.now()) / 1000) : 0 };
}

async function request(path: string, key: SitaProductKey, accept: string): Promise<Response> {
  if (!enabledProducts().has(key)) throw new NotConfiguredError(`SITA product "${key}" is not enabled (SITA_PRODUCTS)`);
  const p = product(key);
  const st = stateFor(key);
  if (Date.now() < st.blockedUntil) {
    throw new UpstreamError(`${p.name} rate limit reached — serving cache until the window resets`, 429, Math.ceil((st.blockedUntil - Date.now()) / 1000));
  }
  const url = `${p.baseUrl}${path}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getAccessToken(p.tokenUrl);
    const res = await fetchWithTimeout(url, {
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: accept },
      timeoutMs: config.sita.timeoutMs,
    });
    const rem = res.headers.get("x-ratelimit-remaining");
    const lim = res.headers.get("x-ratelimit-limit");
    if (rem) st.remaining = Number(rem);
    if (lim) st.limit = Number(lim);

    if (res.status === 401 && attempt === 0) {
      invalidateToken(p.tokenUrl);
      continue;
    }
    if (res.status === 429) {
      const ra = Number(res.headers.get("retry-after"));
      // Documented as an epoch timestamp; tolerate seconds-delta as well.
      st.blockedUntil = ra > 1e9 ? (ra > 1e12 ? ra : ra * 1000) : Date.now() + (ra || 60) * 1000;
      throw new UpstreamError(`${p.name} rate limit exceeded`, 429, Math.ceil((st.blockedUntil - Date.now()) / 1000));
    }
    if (!res.ok) {
      let body: unknown;
      try {
        body = await res.json();
      } catch {
        body = undefined;
      }
      throw new UpstreamError(`${p.name} request failed (${res.status})`, res.status, undefined, body);
    }
    return res;
  }
  throw new UpstreamError(`${p.name} authentication failed`, 401);
}

export async function sitaGet<T>(path: string, key: SitaProductKey = "flifo"): Promise<T> {
  return (await (await request(path, key, "application/json")).json()) as T;
}

/** For endpoints that answer text/plain (e.g. Flight Follower's base64 image). */
export async function sitaGetText(path: string, key: SitaProductKey): Promise<string> {
  return (await request(path, key, "text/plain, application/json")).text();
}
