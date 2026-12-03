"use client";
import { useStored } from "./useStored";

/** What we keep from a scanned boarding pass. Stored only on this device. */
export interface StoredPass {
  /** The barcode text, kept so the pass can be shown again at the gate. */
  raw: string;
  passengerName: string;
  pnr: string;
  seat: string | null;
  cabin: string;
  compartment: string;
  sequence: string | null;
  frequentFlyer?: string | null;
  freeBaggage?: string | null;
  fastTrack?: boolean;
  source: "camera" | "upload" | "paste" | "sample";
}

export interface Trip {
  /** "LH1234" */
  flightNumber: string;
  addedAt: string;
  /** yyyy-mm-dd, from the pass or entered by the user. */
  date?: string | null;
  from?: string | null;
  to?: string | null;
  pass?: StoredPass | null;
}

const norm = (fn: string) => fn.toUpperCase().replace(/\s/g, "");

export function useTrip() {
  const [trip, setTrip] = useStored<Trip | null>("gateway.trip", null);
  return {
    trip,
    addTrip: (flightNumber: string, extra: Omit<Trip, "flightNumber" | "addedAt"> = {}) =>
      setTrip({ flightNumber: norm(flightNumber), addedAt: new Date().toISOString(), ...extra }),
    removeTrip: () => setTrip(null),
  };
}
