"use client";
import { useEffect, useState } from "react";
import type { TripInsights } from "@/lib/insights";

export interface InsightsQuery {
  carrier: string;
  number: string;
  from: string;
  to: string;
  date?: string | null;
  departure?: string | null;
}

/** Everything-about-the-trip insights (airports, weather, duration, schedule, history, alternatives). */
export function useInsights(q: InsightsQuery | null) {
  const [data, setData] = useState<TripInsights | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const url = q
    ? `/api/insights?${new URLSearchParams({
        carrier: q.carrier,
        number: q.number,
        from: q.from,
        to: q.to,
        ...(q.date ? { date: q.date } : {}),
        ...(q.departure ? { departure: q.departure } : {}),
      })}`
    : null;
  useEffect(() => {
    if (!url) return;
    let alive = true;
    const load = (silent: boolean) => {
      if (!silent) setLoading(true);
      fetch(url)
        .then(async (r) => {
          const j = await r.json();
          if (!alive) return;
          if (!r.ok) throw new Error(j?.error?.message ?? "Request failed");
          setData(j as TripInsights);
          setError(null);
        })
        .catch((e: Error) => alive && setError(e.message))
        .finally(() => alive && setLoading(false));
    };
    load(false);
    const id = setInterval(() => document.visibilityState === "visible" && load(true), 5 * 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [url]);
  return { data, error, loading };
}
