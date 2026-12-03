"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Route } from "@/lib/navigation/graph";

export interface PreviewState {
  x: number;
  y: number;
  floor: number;
  legIndex: number;
  remainingSeconds: number;
}

/** Real seconds of route time per second of animation. */
const SPEEDUP = 14;

/**
 * Animates a dot along a route ("Preview walk"). This is a simulation for
 * demos and planning — it is not live positioning.
 */
export function useWalkPreview(route: Route | null | undefined) {
  const [state, setState] = useState<PreviewState | null>(null);
  const raf = useRef<number | null>(null);

  const stop = useCallback(() => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    setState(null);
  }, []);

  const start = useCallback(() => {
    if (!route || route.legs.length === 0) return;
    if (raf.current) cancelAnimationFrame(raf.current);
    const legs = route.legs;
    const durations = legs.map((l) => Math.max(0.15, l.seconds / SPEEDUP));
    const total = durations.reduce((a, b) => a + b, 0);
    const t0 = performance.now();
    const tick = (now: number) => {
      let t = (now - t0) / 1000;
      if (t >= total) {
        const last = legs[legs.length - 1].to;
        setState({ x: last.x, y: last.y, floor: last.floor, legIndex: legs.length - 1, remainingSeconds: 0 });
        raf.current = null;
        setTimeout(() => setState(null), 1800);
        return;
      }
      let i = 0;
      while (i < legs.length - 1 && t > durations[i]) {
        t -= durations[i];
        i++;
      }
      const leg = legs[i];
      const k = Math.min(1, t / durations[i]);
      const vertical = leg.from.floor !== leg.to.floor;
      const remaining = (total - (now - t0) / 1000) * SPEEDUP;
      setState({
        x: leg.from.x + (leg.to.x - leg.from.x) * k,
        y: leg.from.y + (leg.to.y - leg.from.y) * k,
        floor: vertical ? (k < 0.5 ? leg.from.floor : leg.to.floor) : leg.from.floor,
        legIndex: i,
        remainingSeconds: remaining,
      });
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [route]);

  useEffect(() => stop, [route, stop]);

  return { preview: state, start, stop, running: state !== null };
}
