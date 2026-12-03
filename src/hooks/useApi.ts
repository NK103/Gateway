"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Provenance } from "@/lib/types";

export interface ApiState<T> {
  data: T | undefined;
  meta: Provenance | undefined;
  error: string | null;
  status: number | null;
  loading: boolean;
  reload: () => void;
}

/** Fetch an Envelope<T> endpoint with optional polling (paused when the tab is hidden). */
export function useApi<T>(url: string | null, refreshMs?: number): ApiState<T> {
  const [state, setState] = useState<Omit<ApiState<T>, "reload">>({ data: undefined, meta: undefined, error: null, status: null, loading: Boolean(url) });
  const urlRef = useRef(url);
  urlRef.current = url;

  const load = useCallback(async (u: string, silent: boolean) => {
    if (!silent) setState((s) => ({ ...s, loading: true }));
    try {
      const res = await fetch(u, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (urlRef.current !== u) return;
      if (!res.ok) {
        setState((s) => ({ ...s, error: json?.error?.message ?? `Request failed (${res.status})`, status: res.status, loading: false, data: silent ? s.data : undefined }));
        return;
      }
      setState({ data: json.data as T, meta: json.meta as Provenance, error: null, status: res.status, loading: false });
    } catch {
      if (urlRef.current !== u) return;
      setState((s) => ({ ...s, error: "You appear to be offline.", status: 0, loading: false }));
    }
  }, []);

  useEffect(() => {
    if (!url) {
      setState({ data: undefined, meta: undefined, error: null, status: null, loading: false });
      return;
    }
    load(url, false);
    if (!refreshMs) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") load(url, true);
    }, refreshMs);
    const onVis = () => document.visibilityState === "visible" && load(url, true);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [url, refreshMs, load]);

  const reload = useCallback(() => {
    if (urlRef.current) load(urlRef.current, true);
  }, [load]);

  return { ...state, reload };
}
