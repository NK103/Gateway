/**
 * Journey planner: combines pathfinding with security waiting times.
 *
 * For a landside → airside journey every open checkpoint is evaluated as
 *   walk(start → checkpoint) + queue(checkpoint) + walk(checkpoint → target)
 * and the option with the lowest total is recommended.
 */
import type { AirportMap, Checkpoint, CheckpointWait } from "../types";
import { buildGraph, findRoute, joinRoutes, type Route, type RouteGraph, type RouteOptions } from "./graph";

export interface CheckpointOption {
  checkpoint: Checkpoint;
  wait: CheckpointWait | null;
  /** Queue minutes used in the calculation (null = unknown). */
  waitMinutes: number | null;
  route: Route | null;
  walkSeconds: number | null;
  /** walk + queue, seconds. null when not routable or closed. */
  totalSeconds: number | null;
  available: boolean;
  reason?: string;
}

export interface JourneyPlan {
  route: Route | null;
  requiresSecurity: boolean;
  options: CheckpointOption[];
  recommended: CheckpointOption | null;
  /** The checkpoint the route actually uses (recommended or user-forced). */
  selected: CheckpointOption | null;
  /** Total estimated seconds including the recommended queue. */
  totalSeconds: number | null;
  error?: string;
}

const graphCache = new WeakMap<AirportMap, RouteGraph>();

export function graphFor(map: AirportMap): RouteGraph {
  let g = graphCache.get(map);
  if (!g) {
    g = buildGraph(map.nodes, map.edges);
    graphCache.set(map, g);
  }
  return g;
}

export function planJourney(
  map: AirportMap,
  startNodeId: string,
  targetNodeId: string,
  waits: CheckpointWait[] | null,
  options: RouteOptions,
  /** Force a specific checkpoint (user override). */
  forcedCheckpointId?: string | null,
): JourneyPlan {
  const graph = graphFor(map);
  const start = graph.nodes.get(startNodeId);
  const target = graph.nodes.get(targetNodeId);
  if (!start || !target) {
    return { route: null, requiresSecurity: false, options: [], recommended: null, selected: null, totalSeconds: null, error: "Unknown start or destination." };
  }

  const checkpointNodes = new Set(map.checkpoints.map((c) => c.nodeId));
  const requiresSecurity = start.zone === "landside" && target.zone === "airside";

  if (!requiresSecurity) {
    if (start.zone === "airside" && target.zone === "landside") {
      return {
        route: null,
        requiresSecurity: false,
        options: [],
        recommended: null,
        selected: null,
        totalSeconds: null,
        error: "You're airside. Returning landside requires passing through passport control or an exit — ask airport staff.",
      };
    }
    const route = findRoute(graph, startNodeId, targetNodeId, { ...options, excludeNodes: checkpointNodes });
    return {
      route,
      requiresSecurity: false,
      options: [],
      recommended: null,
      selected: null,
      totalSeconds: route?.seconds ?? null,
      error: route ? undefined : noRouteMessage(options),
    };
  }

  const waitById = new Map((waits ?? []).map((w) => [w.checkpointId, w]));

  const evaluated: CheckpointOption[] = map.checkpoints.map((cp) => {
    const wait = waitById.get(cp.id) ?? null;
    const others = new Set([...checkpointNodes].filter((id) => id !== cp.nodeId));
    const a = findRoute(graph, startNodeId, cp.nodeId, { ...options, excludeNodes: others });
    const b = a ? findRoute(graph, cp.nodeId, targetNodeId, { ...options, excludeNodes: others }) : null;
    const route = a && b ? joinRoutes(a, b) : null;
    const open = wait ? wait.open : true;
    const waitMinutes = wait && wait.open ? wait.waitMinutes : null;
    const walkSeconds = route?.seconds ?? null;
    const available = Boolean(route) && open;
    return {
      checkpoint: cp,
      wait,
      waitMinutes,
      route,
      walkSeconds,
      totalSeconds: available && walkSeconds != null ? walkSeconds + (waitMinutes ?? 0) * 60 : null,
      available,
      reason: !open ? "Closed" : !route ? "No accessible route" : undefined,
    };
  });

  // Known waits first, then unknown waits, then unavailable — each by total.
  const rank = (o: CheckpointOption) => (!o.available ? 2 : o.waitMinutes == null ? 1 : 0);
  const sorted = [...evaluated].sort(
    (x, y) => rank(x) - rank(y) || (x.totalSeconds ?? Infinity) - (y.totalSeconds ?? Infinity),
  );

  const best = sorted.find((o) => o.available) ?? null;
  const chosen = forcedCheckpointId
    ? sorted.find((o) => o.checkpoint.id === forcedCheckpointId && o.available) ?? best
    : best;

  return {
    route: chosen?.route ?? null,
    requiresSecurity: true,
    options: sorted,
    recommended: best,
    selected: chosen,
    totalSeconds: chosen?.totalSeconds ?? null,
    error: chosen ? undefined : noRouteMessage(options),
  };
}

function noRouteMessage(options: RouteOptions): string {
  return options.mode === "step-free"
    ? "No step-free route found. Please ask airport staff for assistance."
    : "No route found between these locations.";
}
