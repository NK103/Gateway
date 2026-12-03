"use client";
import { useStored } from "./useStored";

export interface Trip {
  flightNumber: string;
  addedAt: string;
}

export function useTrip() {
  const [trip, setTrip] = useStored<Trip | null>("gateway.trip", null);
  return {
    trip,
    addTrip: (flightNumber: string) => setTrip({ flightNumber: flightNumber.toUpperCase().replace(/\s/g, ""), addedAt: new Date().toISOString() }),
    removeTrip: () => setTrip(null),
  };
}
