import "server-only";

/**
 * Small in-memory TTL cache with stale-on-error semantics.
 *
 * In production replace with Redis / Upstash so caches are shared across
 * instances; the interface stays the same.
 */
interface Entry<T> {
  value: T;
  storedAt: number;
  expiresAt: number;
  staleUntil: number;
}

const store = new Map<string, Entry<unknown>>();
const MAX_ENTRIES = 500;

export interface CacheResult<T> {
  value: T;
  /** fresh = fetched now, hit = valid cache, stale = expired cache served after an upstream error */
  status: "fresh" | "hit" | "stale";
  storedAt: Date;
}

export async function cached<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  staleMs = 30 * 60_000,
): Promise<CacheResult<T>> {
  const now = Date.now();
  const e = store.get(key) as Entry<T> | undefined;
  if (e && e.expiresAt > now) return { value: e.value, status: "hit", storedAt: new Date(e.storedAt) };
  try {
    const value = await fetcher();
    if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value as string);
    store.set(key, { value, storedAt: now, expiresAt: now + ttlMs, staleUntil: now + ttlMs + staleMs });
    return { value, status: "fresh", storedAt: new Date(now) };
  } catch (err) {
    if (e && e.staleUntil > now) return { value: e.value, status: "stale", storedAt: new Date(e.storedAt) };
    throw err;
  }
}

export function invalidate(prefix: string) {
  for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k);
}
