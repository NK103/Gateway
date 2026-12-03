/**
 * Pedestrian routing over the airport graph (A*).
 *
 * Costs are travel times in seconds so that walking, moving walkways and
 * floor changes can be compared on a single scale.
 */
import type { EdgeKind, PathEdge, PathNode } from "../types";

export type RouteMode = "fastest" | "avoid-stairs" | "step-free";

export interface RouteOptions {
  mode: RouteMode;
  /** Walking speed in metres per second. 1.3 = typical, 1.0 = relaxed. */
  walkingSpeed: number;
  /** Nodes that must not be used (e.g. other security checkpoints). */
  excludeNodes?: ReadonlySet<string>;
}

export const DEFAULT_ROUTE_OPTIONS: RouteOptions = { mode: "fastest", walkingSpeed: 1.3 };

/** Extra speed added by a moving walkway (m/s). */
export const TRAVELATOR_SPEED = 0.65;

/** Fixed time for a one-floor change, including typical waiting. */
export const VERTICAL_SECONDS: Record<"elevator" | "escalator" | "stairs", number> = {
  elevator: 45,
  escalator: 20,
  stairs: 25,
};

export interface Adjacent {
  edge: PathEdge;
  to: string;
}

export interface RouteGraph {
  nodes: Map<string, PathNode>;
  adjacency: Map<string, Adjacent[]>;
}

export interface RouteLeg {
  edge: PathEdge;
  from: PathNode;
  to: PathNode;
  seconds: number;
}

export interface Route {
  nodeIds: string[];
  legs: RouteLeg[];
  /** Total travel time in seconds (excluding security queue). */
  seconds: number;
  /** Horizontal distance walked or carried on travelators, metres. */
  distance: number;
  floorChanges: number;
  usesStairs: boolean;
  usesEscalator: boolean;
  usesElevator: boolean;
}

export function buildGraph(nodes: PathNode[], edges: PathEdge[]): RouteGraph {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const adjacency = new Map<string, Adjacent[]>();
  const push = (from: string, a: Adjacent) => {
    const list = adjacency.get(from);
    if (list) list.push(a);
    else adjacency.set(from, [a]);
  };
  for (const e of edges) {
    if (!nodeMap.has(e.source) || !nodeMap.has(e.target)) {
      throw new Error(`Edge ${e.id} references a missing node`);
    }
    push(e.source, { edge: e, to: e.target });
    if (!e.oneway) push(e.target, { edge: e, to: e.source });
  }
  return { nodes: nodeMap, adjacency };
}

export function edgeAllowed(kind: EdgeKind, mode: RouteMode): boolean {
  if (mode === "avoid-stairs") return kind !== "stairs";
  if (mode === "step-free") return kind !== "stairs" && kind !== "escalator";
  return true;
}

export function edgeSeconds(edge: PathEdge, speed: number): number {
  switch (edge.kind) {
    case "walk":
    case "security":
      return edge.distance / speed;
    case "travelator":
      return edge.distance / (speed + TRAVELATOR_SPEED);
    case "elevator":
    case "escalator":
    case "stairs":
      return VERTICAL_SECONDS[edge.kind];
  }
}

// Minimal binary heap keyed on f-score.
class MinHeap {
  private items: { id: string; f: number }[] = [];
  get size() {
    return this.items.length;
  }
  push(id: string, f: number) {
    const a = this.items;
    a.push({ id, f });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): { id: string; f: number } | undefined {
    const a = this.items;
    if (a.length === 0) return undefined;
    const top = a[0];
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

/**
 * A* shortest-time path. Returns null when no path satisfies the options
 * (e.g. step-free mode with no elevator available).
 */
export function findRoute(
  graph: RouteGraph,
  startId: string,
  targetId: string,
  options: RouteOptions = DEFAULT_ROUTE_OPTIONS,
): Route | null {
  const start = graph.nodes.get(startId);
  const target = graph.nodes.get(targetId);
  if (!start || !target) return null;
  const exclude = options.excludeNodes;
  const maxSpeed = options.walkingSpeed + TRAVELATOR_SPEED;
  // Admissible: straight-line distance at the fastest possible speed.
  const h = (n: PathNode) => Math.hypot(n.x - target.x, n.y - target.y) / maxSpeed;

  const g = new Map<string, number>([[startId, 0]]);
  const came = new Map<string, { prev: string; edge: PathEdge; seconds: number }>();
  const closed = new Set<string>();
  const open = new MinHeap();
  open.push(startId, h(start));

  while (open.size > 0) {
    const { id } = open.pop()!;
    if (closed.has(id)) continue;
    if (id === targetId) break;
    closed.add(id);
    for (const { edge, to } of graph.adjacency.get(id) ?? []) {
      if (closed.has(to)) continue;
      if (exclude?.has(to) && to !== targetId) continue;
      if (!edgeAllowed(edge.kind, options.mode)) continue;
      const s = edgeSeconds(edge, options.walkingSpeed);
      const cand = g.get(id)! + s;
      if (cand < (g.get(to) ?? Infinity)) {
        g.set(to, cand);
        came.set(to, { prev: id, edge, seconds: s });
        open.push(to, cand + h(graph.nodes.get(to)!));
      }
    }
  }

  if (!g.has(targetId)) return null;

  const legs: RouteLeg[] = [];
  let cur = targetId;
  while (cur !== startId) {
    const c = came.get(cur)!;
    legs.push({ edge: c.edge, from: graph.nodes.get(c.prev)!, to: graph.nodes.get(cur)!, seconds: c.seconds });
    cur = c.prev;
  }
  legs.reverse();
  return summarise([startId, ...legs.map((l) => l.to.id)], legs);
}

export function summarise(nodeIds: string[], legs: RouteLeg[]): Route {
  let seconds = 0;
  let distance = 0;
  let floorChanges = 0;
  for (const l of legs) {
    seconds += l.seconds;
    distance += l.edge.distance;
    if (l.from.floor !== l.to.floor) floorChanges++;
  }
  return {
    nodeIds,
    legs,
    seconds,
    distance,
    floorChanges,
    usesStairs: legs.some((l) => l.edge.kind === "stairs"),
    usesEscalator: legs.some((l) => l.edge.kind === "escalator"),
    usesElevator: legs.some((l) => l.edge.kind === "elevator"),
  };
}

/** Concatenate two routes that share the junction node. */
export function joinRoutes(a: Route, b: Route): Route {
  if (a.nodeIds[a.nodeIds.length - 1] !== b.nodeIds[0]) {
    throw new Error("Routes do not connect");
  }
  return summarise([...a.nodeIds, ...b.nodeIds.slice(1)], [...a.legs, ...b.legs]);
}

/** Nearest graph node on a floor (used for "tap to set my position"). */
export function nearestNodeOnFloor(
  nodes: Iterable<PathNode>,
  floor: number,
  x: number,
  y: number,
  filter?: (n: PathNode) => boolean,
): PathNode | null {
  let best: PathNode | null = null;
  let bestD = Infinity;
  for (const n of nodes) {
    if (n.floor !== floor) continue;
    if (filter && !filter(n)) continue;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}
