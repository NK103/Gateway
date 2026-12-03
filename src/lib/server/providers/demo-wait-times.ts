import "server-only";
import type { CheckpointWait, Congestion, WaitTimes } from "../../types";
import { demoAirportMap } from "../../airport/demo-airport";

/**
 * Simulated security queue times for the demo airport.
 *
 * Model: a time-of-day demand curve (morning and evening peaks), a per-
 * checkpoint factor (central checkpoint B is the most popular), and smooth
 * noise that changes every 2 minutes. Deterministic for a given minute, so
 * all users see the same simulated values. NEVER presented as live data.
 */

const FACTOR: Record<string, number> = { "sec-a": 0.75, "sec-b": 1.55, "sec-c": 1.0 };

function demand(hour: number): number {
  // Two gaussian peaks: ~06:30 and ~17:30, plus a base load.
  const peak = (h: number, c: number, w: number) => Math.exp(-((h - c) ** 2) / (2 * w * w));
  return 4 + 16 * peak(hour, 6.5, 1.3) + 13 * peak(hour, 17.5, 1.8) + 6 * peak(hour, 12, 2.5);
}

function noise(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x); // 0..1
}

export function congestionFor(min: number | null, open: boolean): Congestion {
  if (!open) return "closed";
  if (min == null) return "unknown";
  if (min < 10) return "low";
  if (min < 20) return "moderate";
  return "high";
}

function isOpen(hours: string | undefined, d: Date): boolean {
  if (!hours) return true;
  const [a, b] = hours.split("-").map((t) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  });
  const cur = d.getHours() * 60 + d.getMinutes();
  return a <= b ? cur >= a && cur < b : cur >= a || cur < b;
}

export function demoWaitTimes(now = new Date()): WaitTimes {
  const bucket = Math.floor(now.getTime() / 120_000); // 2-minute buckets
  const updated = new Date(bucket * 120_000);
  const hour = now.getHours() + now.getMinutes() / 60;
  const checkpoints: CheckpointWait[] = demoAirportMap.checkpoints.map((cp, i) => {
    const open = isOpen(cp.hours, now);
    const n = 0.85 + 0.3 * noise(bucket * 7 + i * 101);
    const wait = open ? Math.max(1, Math.round(demand(hour) * (FACTOR[cp.id] ?? 1) * n)) : null;
    return {
      checkpointId: cp.id,
      name: cp.name,
      waitMinutes: wait,
      rangeMinutes: wait != null ? [Math.max(0, wait - 3), wait + 4] : undefined,
      congestion: congestionFor(wait, open),
      open,
      lastUpdated: updated.toISOString(),
    };
  });
  return { airportIata: "GWY", checkpoints };
}
