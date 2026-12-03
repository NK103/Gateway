/**
 * Turns a computed route into calm, human turn-by-turn steps.
 */
import type { AirportMap, PathNode } from "../types";
import type { Route, RouteLeg } from "./graph";

export type StepIcon =
  | "start"
  | "straight"
  | "left"
  | "right"
  | "security"
  | "elevator"
  | "escalator"
  | "stairs"
  | "travelator"
  | "arrive";

export interface Step {
  icon: StepIcon;
  text: string;
  detail?: string;
  floor: number;
  /** Node where the step begins (used to focus the map). */
  nodeId: string;
  distance: number;
  seconds: number;
}

const TURN_THRESHOLD_DEG = 35;

function heading(a: PathNode, b: PathNode) {
  return Math.atan2(b.y - a.y, b.x - a.x);
}

function turnBetween(prev: RouteLeg, next: RouteLeg): "left" | "right" | "straight" {
  const h1 = heading(prev.from, prev.to);
  const h2 = heading(next.from, next.to);
  let d = ((h2 - h1) * 180) / Math.PI;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  if (Math.abs(d) < TURN_THRESHOLD_DEG) return "straight";
  return d > 0 ? "left" : "right"; // y axis points north → CCW is left
}

function floorName(map: AirportMap, level: number) {
  const f = map.airport.terminals[0].floors.find((fl) => fl.level === level);
  return f ? `${f.shortName} · ${f.name}` : `Level ${level}`;
}

function placeName(map: AirportMap, n: PathNode): string | undefined {
  if (n.name) return n.name;
  return undefined;
}

export function buildSteps(map: AirportMap, route: Route, waitMinutes?: number | null): Step[] {
  const steps: Step[] = [];
  const legs = route.legs;
  if (legs.length === 0) return steps;

  const first = legs[0].from;
  steps.push({
    icon: "start",
    text: `Start at ${placeName(map, first) ?? "your position"}`,
    detail: floorName(map, first.floor),
    floor: first.floor,
    nodeId: first.id,
    distance: 0,
    seconds: 0,
  });

  // Accumulator for horizontal walking.
  let acc: { legs: RouteLeg[]; icon: StepIcon } | null = null;

  const flush = () => {
    if (!acc || acc.legs.length === 0) return;
    const dist = acc.legs.reduce((s, l) => s + l.edge.distance, 0);
    const secs = acc.legs.reduce((s, l) => s + l.seconds, 0);
    const end = acc.legs[acc.legs.length - 1].to;
    const towards = end.type !== "gate" && end.type !== "checkpoint" ? placeName(map, end) : undefined;
    let text: string;
    if (acc.icon === "travelator") text = "Use the moving walkway";
    else if (acc.icon === "left") text = towards ? `Turn left towards ${towards}` : "Turn left";
    else if (acc.icon === "right") text = towards ? `Turn right towards ${towards}` : "Turn right";
    else text = towards ? `Continue to ${towards}` : "Continue straight";
    if (dist >= 1) {
      steps.push({
        icon: acc.icon,
        text,
        detail: `${Math.round(dist)} m`,
        floor: acc.legs[0].from.floor,
        nodeId: acc.legs[0].from.id,
        distance: dist,
        seconds: secs,
      });
    }
    acc = null;
  };

  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    const kind = leg.edge.kind;

    if (kind === "security") {
      // Two security legs (queue → checkpoint → airside); emit one step.
      if (leg.to.type === "checkpoint") {
        flush();
        steps.push({
          icon: "security",
          text: `Go through ${leg.to.name ?? "security"}`,
          detail:
            waitMinutes == null
              ? "Queue time unknown"
              : waitMinutes === 0
                ? "No queue reported"
                : `About ${waitMinutes} min queue`,
          floor: leg.to.floor,
          nodeId: leg.to.id,
          distance: 0,
          seconds: (waitMinutes ?? 0) * 60,
        });
      }
      continue;
    }

    if (kind === "elevator" || kind === "escalator" || kind === "stairs") {
      flush();
      const up = leg.to.floor > leg.from.floor;
      const what = kind === "elevator" ? "the elevator" : kind === "escalator" ? "the escalator" : "the stairs";
      steps.push({
        icon: kind,
        text: `Take ${what} ${up ? "up" : "down"} to ${floorName(map, leg.to.floor)}`,
        detail: `About ${Math.round(leg.seconds)} s`,
        floor: leg.from.floor,
        nodeId: leg.from.id,
        distance: 0,
        seconds: leg.seconds,
      });
      continue;
    }

    const icon: StepIcon = kind === "travelator" ? "travelator" : "straight";
    const prevLeg = i > 0 ? legs[i - 1] : null;
    const turn =
      prevLeg && (prevLeg.edge.kind === "walk" || prevLeg.edge.kind === "travelator" || prevLeg.edge.kind === "security")
        ? turnBetween(prevLeg, leg)
        : "straight";

    // The final hop into a gate room is described by the arrival step.
    if (i === legs.length - 1 && leg.to.type === "gate") {
      flush();
      break;
    }

    if (acc && acc.icon === icon && turn === "straight") {
      acc.legs.push(leg);
    } else if (acc && icon === "straight" && acc.icon !== "travelator" && turn === "straight") {
      acc.legs.push(leg);
    } else {
      flush();
      acc = { legs: [leg], icon: icon === "travelator" ? "travelator" : turn === "straight" ? "straight" : turn };
    }
  }
  flush();

  const lastLeg = legs[legs.length - 1];
  const dest = lastLeg.to;
  let side = "";
  if (dest.type === "gate" && legs.length >= 2) {
    const corridor = legs[legs.length - 2];
    const cx = corridor.to.x - corridor.from.x;
    const cy = corridor.to.y - corridor.from.y;
    const gx = dest.x - lastLeg.from.x;
    const gy = dest.y - lastLeg.from.y;
    const cross = cx * gy - cy * gx;
    if (Math.abs(cross) > 1e-6) side = cross > 0 ? " on your left" : " on your right";
  }
  steps.push({
    icon: "arrive",
    text: `${placeName(map, dest) ?? "Destination"}${side}`,
    detail: "You have arrived",
    floor: dest.floor,
    nodeId: dest.id,
    distance: lastLeg.edge.distance,
    seconds: lastLeg.seconds,
  });

  return steps;
}
