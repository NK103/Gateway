import { describe, expect, it } from "vitest";
import { demoAirportMap as map } from "@/lib/airport/demo-airport";
import { buildGraph, findRoute } from "@/lib/navigation/graph";
import { planJourney } from "@/lib/navigation/planner";
import { buildSteps } from "@/lib/navigation/instructions";
import { computeReadiness } from "@/lib/navigation/readiness";
import type { CheckpointWait, Flight } from "@/lib/types";

const graph = buildGraph(map.nodes, map.edges);
const fastest = { mode: "fastest" as const, walkingSpeed: 1.3 };
const wait = (id: string, m: number | null, open = true): CheckpointWait => ({
  checkpointId: id,
  name: id,
  waitMinutes: m,
  congestion: "low",
  open,
  lastUpdated: new Date().toISOString(),
});

describe("demo airport graph", () => {
  it("has unique node and edge ids", () => {
    expect(new Set(map.nodes.map((n) => n.id)).size).toBe(map.nodes.length);
    expect(new Set(map.edges.map((e) => e.id)).size).toBe(map.edges.length);
  });

  it("every gate is reachable from Entrance 1", () => {
    for (const g of map.gates) {
      expect(findRoute(graph, "E1", g.nodeId, fastest), g.code).not.toBeNull();
    }
  });

  it("security is one-way: no route from airside back to landside", () => {
    expect(findRoute(graph, "G_A7", "E1", fastest)).toBeNull();
  });
});

describe("routing", () => {
  it("routes from the rail station (L0) to a Pier A gate with one floor change", () => {
    const r = findRoute(graph, "RAIL", "G_A7", fastest)!;
    expect(r).not.toBeNull();
    expect(r.floorChanges).toBe(1);
    expect(r.legs.some((l) => l.edge.kind === "security")).toBe(true);
  });

  it("prefers the escalator when fastest, the elevator when step-free", () => {
    const fast = findRoute(graph, "RAIL", "G_A7", fastest)!;
    expect(fast.usesEscalator).toBe(true);
    const stepFree = findRoute(graph, "RAIL", "G_A7", { mode: "step-free", walkingSpeed: 1.3 })!;
    expect(stepFree.usesElevator).toBe(true);
    expect(stepFree.usesEscalator || stepFree.usesStairs).toBe(false);
    expect(stepFree.seconds).toBeGreaterThan(fast.seconds);
  });

  it("uses travelators on Pier A", () => {
    const r = findRoute(graph, "MK", "G_A11", fastest)!;
    expect(r.legs.some((l) => l.edge.kind === "travelator")).toBe(true);
  });

  it("bus gates on Pier C require going down to L0 airside", () => {
    const r = findRoute(graph, "MK", "G_C4", { mode: "avoid-stairs", walkingSpeed: 1.3 })!;
    expect(r.floorChanges).toBe(1);
    expect(r.usesStairs).toBe(false);
  });
});

describe("checkpoint-aware planning", () => {
  it("recommends the checkpoint with the lowest walk + queue total", () => {
    // Central B is closest from the check-in hall but has a long queue.
    const plan = planJourney(map, "LS_C", "G_A7", [wait("sec-a", 6), wait("sec-b", 25), wait("sec-c", 12)], fastest);
    expect(plan.requiresSecurity).toBe(true);
    expect(plan.recommended?.checkpoint.id).toBe("sec-a");
    const totals = plan.options.filter((o) => o.available).map((o) => o.totalSeconds!);
    expect(totals).toEqual([...totals].sort((a, b) => a - b));
  });

  it("skips closed checkpoints", () => {
    const plan = planJourney(map, "E2", "G_B3", [wait("sec-a", 30), wait("sec-b", 30), wait("sec-c", 0, false)], fastest);
    expect(plan.recommended?.checkpoint.id).not.toBe("sec-c");
    expect(plan.options.find((o) => o.checkpoint.id === "sec-c")?.available).toBe(false);
  });

  it("honours a forced checkpoint", () => {
    const plan = planJourney(map, "LS_C", "G_A7", [wait("sec-a", 6), wait("sec-b", 25), wait("sec-c", 12)], fastest, "sec-b");
    expect(plan.selected?.checkpoint.id).toBe("sec-b");
    expect(plan.route?.nodeIds).toContain("SEC_B");
  });

  it("does not require security when already airside", () => {
    const plan = planJourney(map, "MK", "G_B4", null, fastest);
    expect(plan.requiresSecurity).toBe(false);
    expect(plan.route).not.toBeNull();
  });
});

describe("instructions", () => {
  it("produces start, security, floor change and arrival steps", () => {
    const plan = planJourney(map, "RAIL", "G_A8", [wait("sec-a", 5), wait("sec-b", 5), wait("sec-c", 5)], fastest);
    const steps = buildSteps(map, plan.route!, 5);
    expect(steps[0].icon).toBe("start");
    expect(steps.some((s) => s.icon === "escalator")).toBe(true);
    expect(steps.some((s) => s.icon === "security")).toBe(true);
    const last = steps[steps.length - 1];
    expect(last.icon).toBe("arrive");
    expect(last.text).toMatch(/Gate A8 on your (left|right)/);
  });
});

describe("readiness", () => {
  const now = new Date("2026-12-03T18:00:00Z");
  const flight = (boardingInMin: number): Flight => ({
    id: "x",
    flightNumber: "LH1234",
    displayNumber: "LH 1234",
    airline: { iata: "LH", name: "Lufthansa" },
    origin: { iata: "GWY", name: "Gateway", city: "Gateway" },
    destination: { iata: "MUC", name: "Munich", city: "Munich" },
    terminal: "1",
    gate: "A7",
    scheduledDeparture: new Date(now.getTime() + (boardingInMin + 30) * 60_000).toISOString(),
    estimatedDeparture: null,
    actualDeparture: null,
    scheduledArrival: null,
    estimatedArrival: null,
    boardingTime: new Date(now.getTime() + boardingInMin * 60_000).toISOString(),
    boardingTimeSource: "demo",
    status: { code: "ON", text: "On time", category: "on-time" },
    delayMinutes: 0,
    gateRemark: null,
    aircraft: null,
    lastUpdated: now.toISOString(),
    gateChanges: [],
  });

  it("is relaxed with plenty of time", () => {
    expect(computeReadiness(flight(90), now, 600, 8).level).toBe("relaxed");
  });
  it("asks to leave now when slack is small", () => {
    expect(computeReadiness(flight(22), now, 600, 8).level).toBe("leave-now");
  });
  it("flags at-risk when even the gate-close window is missed", () => {
    expect(computeReadiness(flight(-25), now, 900, 15).level).toBe("at-risk");
  });
});
