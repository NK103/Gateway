import "server-only";

export class UpstreamError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly retryAfterSec?: number,
    public readonly body?: unknown,
  ) {
    super(message);
    this.name = "UpstreamError";
  }
}

export class NotConfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotConfiguredError";
  }
}

/** fetch with timeout and one retry on network errors / 5xx. */
export async function fetchWithTimeout(url: string, init: RequestInit & { timeoutMs?: number } = {}, retries = 1): Promise<Response> {
  const { timeoutMs = 8000, ...rest } = init;
  for (let attempt = 0; ; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...rest, signal: ctrl.signal, cache: "no-store" });
      if (res.status >= 500 && attempt < retries) {
        await sleep(400 * (attempt + 1));
        continue;
      }
      return res;
    } catch (err) {
      if (attempt < retries) {
        await sleep(400 * (attempt + 1));
        continue;
      }
      throw new UpstreamError(`Network error calling ${new URL(url).host}: ${(err as Error).message}`, 0);
    } finally {
      clearTimeout(t);
    }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
