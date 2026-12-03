"use client";
import { useMemo } from "react";
import type { Flight } from "@/lib/types";
import { computeReadiness } from "@/lib/navigation/readiness";
import { DEFAULT_ROUTE_OPTIONS } from "@/lib/navigation/graph";
import { DEMO_IATA, gateNodeId, useAirportMap, useJourney, useWaitTimes } from "./useAirport";
import { usePosition } from "./usePosition";
import { useNow } from "./useNow";

/** Readiness for a flight departing from an airport GATEWAY can route in. */
export function useReadiness(flight: Flight | null | undefined) {
  const mapApi = useAirportMap();
  const waitsApi = useWaitTimes();
  const { position } = usePosition();
  const now = useNow(30_000);
  const map = mapApi.data;
  const atMappedAirport = Boolean(flight && flight.origin.iata === DEMO_IATA);
  const target = atMappedAirport ? gateNodeId(map, flight?.gate) : null;
  const start = position?.nodeId ?? map?.defaultStartNodeId ?? null;
  const plan = useJourney(map, waitsApi.data, start, target, DEFAULT_ROUTE_OPTIONS);

  const readiness = useMemo(() => {
    if (!flight || !plan?.route) return null;
    return computeReadiness(flight, now, plan.route.seconds, plan.selected?.waitMinutes ?? null);
  }, [flight, plan, now]);

  const startNode = map?.nodes.find((n) => n.id === start);
  return {
    readiness,
    plan,
    navigable: Boolean(target),
    atMappedAirport,
    fromLabel: position?.label ?? (startNode?.name ? `${startNode.name} (default start)` : undefined),
    waitsMeta: waitsApi.meta,
  };
}
