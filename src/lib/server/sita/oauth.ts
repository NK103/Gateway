import "server-only";
import { config } from "../config";
import { fetchWithTimeout, NotConfiguredError, UpstreamError } from "../http";

/**
 * SITA OAuth2 client-credentials token provider.
 *
 * Per developer.aero (SITA Flight Status API §2.1.2, checked Dec 2026):
 *   - Token endpoint: https://sitaopen.api.aero/flifo/oauth/token
 *   - API key = client_id, consumer secret = client_secret,
 *     sent base64-encoded in an `Authorization: Basic …` header.
 *   - Tokens expire one hour after issue.
 *   - API calls then send `Authorization: Bearer <access_token>`.
 *
 * Each SITA product has its own token path (e.g. /flifo/oauth/token,
 * /fids/oauth/token), so the token URL is derived from the product base URL
 * unless SITA_TOKEN_URL overrides it.
 */
interface Token {
  accessToken: string;
  expiresAt: number;
}

const tokens = new Map<string, Token>();
const inflight = new Map<string, Promise<Token>>();

export function tokenUrlFor(baseUrl: string) {
  return config.sita.tokenUrl ?? `${baseUrl}/oauth/token`;
}

export async function getAccessToken(baseUrl = config.sita.baseUrl): Promise<string> {
  const { clientId, clientSecret } = config.sita;
  if (!clientId || !clientSecret) {
    throw new NotConfiguredError("SITA_CLIENT_ID / SITA_CLIENT_SECRET are not set");
  }
  const url = tokenUrlFor(baseUrl);
  const existing = tokens.get(url);
  if (existing && existing.expiresAt - 60_000 > Date.now()) return existing.accessToken;

  let p = inflight.get(url);
  if (!p) {
    p = requestToken(url, clientId, clientSecret).finally(() => inflight.delete(url));
    inflight.set(url, p);
  }
  const t = await p;
  tokens.set(url, t);
  return t.accessToken;
}

async function requestToken(url: string, clientId: string, clientSecret: string): Promise<Token> {
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const res = await fetchWithTimeout(url, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    // Standard OAuth2 client-credentials grant (RFC 6749 §4.4).
    body: "grant_type=client_credentials",
    timeoutMs: config.sita.timeoutMs,
  });
  if (!res.ok) {
    throw new UpstreamError(`SITA token request failed (${res.status})`, res.status);
  }
  const json = (await res.json()) as { access_token?: string; expires_in?: string | number };
  if (!json.access_token) throw new UpstreamError("SITA token response had no access_token", 502);
  const expiresIn = Number(json.expires_in ?? 3600);
  return { accessToken: json.access_token, expiresAt: Date.now() + (Number.isFinite(expiresIn) ? expiresIn : 3600) * 1000 };
}

/** Drop a cached token (e.g. after a 401). */
export function invalidateToken(baseUrl = config.sita.baseUrl) {
  tokens.delete(tokenUrlFor(baseUrl));
}
