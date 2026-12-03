"use client";
import { useMemo } from "react";
import type { AirportMap, WaitTimes } from "@/lib/types";
import { useApi } from "./useApi";
import { planJourney, type JourneyPlan } from "@/lib/navigation/planner";
import type { RouteOptions } from "@/lib/navigation/graph";

export const DEMO_IATA = "GWY";

export function useAirportMap(iata = DEMO_IATA) {
  return useApi<AirportMap>(`/api/airports/${iata}/map`);
}

export function useWaitTimes(iata = DEMO_IATA) {
  return useApi<WaitTimes>(`/api/waittimes/${iata}`, 60_000);
}

export function gateNodeId(map: AirportMap | undefined, gate: string | null | undefined): string | null {
  if (!map || !gate) return null;
  return map.gates.find((g) => g.code.toUpperCase() === gate.toUpperCase())?.nodeId ?? null;
}

export function useJourney(
  map: AirportMap | undefined,
  waits: WaitTimes | undefined,
  startNodeId: string | null | undefined,
  targetNodeId: string | null | undefined,
  options: RouteOptions,
  forcedCheckpointId?: string | null,
): JourneyPlan | null {
  return useMemo(() => {
    if (!map || !startNodeId || !targetNodeId) return null;
    return planJourney(map, startNodeId, targetNodeId, waits?.checkpoints ?? null, options, forcedCheckpointId);
  }, [map, waits, startNodeId, targetNodeId, options, forcedCheckpointId]);
}
