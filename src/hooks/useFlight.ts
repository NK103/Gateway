"use client";
import { useEffect, useRef, useState } from "react";
import type { Flight } from "@/lib/types";
import { useApi } from "./useApi";
import { useToast } from "@/components/ui/Toast";

export interface GateChange {
  from: string | null;
  to: string | null;
  at: string;
}

const POLL_MS = 30_000;

/**
 * Flight status with polling and gate-change detection.
 * A gate change is detected either from provider history or by comparing
 * against the last gate this device saw for the flight.
 */
export function useFlight(flightNumber: string | null | undefined, date?: string | null) {
  const qs = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? `?date=${date}` : "";
  const api = useApi<Flight>(flightNumber ? `/api/flights/${encodeURIComponent(flightNumber)}${qs}` : null, POLL_MS);
  const [gateChange, setGateChange] = useState<GateChange | null>(null);
  const { push } = useToast();
  const announced = useRef<string | null>(null);

  const flight = api.data;
  useEffect(() => {
    if (!flight) return;
    const key = `gateway.gate.${flight.id}`;
    const last = window.localStorage.getItem(key);
    let change: GateChange | null = null;
    if (last && flight.gate && last !== flight.gate) {
      change = { from: last, to: flight.gate, at: new Date().toISOString() };
    } else {
      const h = flight.gateChanges[flight.gateChanges.length - 1];
      if (h && h.to === flight.gate && Date.now() - new Date(h.at).getTime() < 60 * 60_000) change = h;
    }
    if (flight.gate) window.localStorage.setItem(key, flight.gate);
    if (change) {
      setGateChange(change);
      const sig = `${flight.id}:${change.to}`;
      if (announced.current !== sig && (last !== flight.gate || !announced.current)) {
        announced.current = sig;
        if (last && last !== flight.gate) {
          push({
            tone: "attention",
            title: `Gate changed to ${change.to}`,
            body: `${flight.displayNumber} now departs from Gate ${change.to}${change.from ? ` (was ${change.from})` : ""}. Your route has been updated.`,
          });
        }
      }
    }
  }, [flight, push]);

  return { ...api, flight, gateChange };
}
