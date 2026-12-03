import "server-only";
import { NextResponse } from "next/server";

export function jsonOk<T>(body: T, maxAgeSec = 0) {
  return NextResponse.json(body, {
    headers: { "Cache-Control": maxAgeSec ? `public, max-age=${maxAgeSec}, stale-while-revalidate=${maxAgeSec * 2}` : "no-store" },
  });
}

export function jsonError(message: string, status = 500, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: { message, ...extra } }, { status, headers: { "Cache-Control": "no-store" } });
}
