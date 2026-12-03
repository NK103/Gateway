import "server-only";
import type { Flight, FlightStatusCategory } from "../../types";

/**
 * Demo flight board for the fictional Gateway International (GWY) airport.
 *
 * Times are anchored to "now" so the demo always has upcoming departures.
 * These flights are SIMULATED — airline codes are used only to make the
 * demo recognisable; nothing here reflects a real schedule.
 */

interface DemoSeed {
  airline: [string, string];
  number: string;
  dest: [string, string, string];
  gate: string;
  depOffsetMin: number;
  boardingLeadMin: number;
  delayMin?: number;
  status?: FlightStatusCategory;
  aircraft: string;
  durationMin: number;
}

const SEEDS: DemoSeed[] = [
  { airline: ["LH", "Lufthansa"], number: "1234", dest: ["MUC", "Munich Airport", "Munich"], gate: "A7", depOffsetMin: 95, boardingLeadMin: 35, aircraft: "Airbus A320neo", durationMin: 75 },
  { airline: ["BA", "British Airways"], number: "917", dest: ["LHR", "London Heathrow", "London"], gate: "B4", depOffsetMin: 42, boardingLeadMin: 30, aircraft: "Airbus A321", durationMin: 95 },
  { airline: ["AF", "Air France"], number: "1145", dest: ["CDG", "Paris Charles de Gaulle", "Paris"], gate: "A3", depOffsetMin: 150, boardingLeadMin: 30, delayMin: 25, aircraft: "Airbus A220-300", durationMin: 85 },
  { airline: ["KL", "KLM"], number: "1772", dest: ["AMS", "Amsterdam Schiphol", "Amsterdam"], gate: "C2", depOffsetMin: 70, boardingLeadMin: 35, aircraft: "Embraer 175", durationMin: 80 },
  { airline: ["SK", "SAS"], number: "1622", dest: ["CPH", "Copenhagen Airport", "Copenhagen"], gate: "A11", depOffsetMin: 120, boardingLeadMin: 30, aircraft: "Airbus A320neo", durationMin: 90 },
  { airline: ["UA", "United Airlines"], number: "961", dest: ["EWR", "Newark Liberty", "New York"], gate: "B9", depOffsetMin: 215, boardingLeadMin: 50, aircraft: "Boeing 767-300ER", durationMin: 520 },
  { airline: ["EK", "Emirates"], number: "52", dest: ["DXB", "Dubai International", "Dubai"], gate: "B10", depOffsetMin: 265, boardingLeadMin: 45, aircraft: "Boeing 777-300ER", durationMin: 380 },
  { airline: ["TP", "TAP Air Portugal"], number: "581", dest: ["LIS", "Lisbon Airport", "Lisbon"], gate: "A1", depOffsetMin: -12, boardingLeadMin: 30, status: "departed", aircraft: "Airbus A321neo", durationMin: 170 },
  { airline: ["LX", "SWISS"], number: "1813", dest: ["ZRH", "Zurich Airport", "Zurich"], gate: "B2", depOffsetMin: 22, boardingLeadMin: 30, aircraft: "Airbus A220-100", durationMin: 70 },
  { airline: ["IB", "Iberia"], number: "3417", dest: ["MAD", "Madrid-Barajas", "Madrid"], gate: "C5", depOffsetMin: 185, boardingLeadMin: 35, aircraft: "Airbus A320", durationMin: 150 },
];

const ORIGIN = { iata: "GWY", name: "Gateway International (Demo)", city: "Gateway City" };

interface DemoState {
  anchor: number;
  gates: Map<string, string>;
  changes: Map<string, Flight["gateChanges"]>;
  autoChangeDone: boolean;
}

const g = globalThis as unknown as { __gatewayDemo?: DemoState };

function state(): DemoState {
  const now = Date.now();
  const s = g.__gatewayDemo;
  // Re-anchor every 2 h so the board keeps rolling forward.
  if (!s || now - s.anchor > 2 * 3600_000) {
    g.__gatewayDemo = {
      anchor: Math.floor(now / 300_000) * 300_000,
      gates: new Map(SEEDS.map((x) => [x.airline[0] + x.number, x.gate])),
      changes: new Map(),
      autoChangeDone: false,
    };
  }
  return g.__gatewayDemo!;
}

/** SK1622 gets an automatic gate change four minutes into a demo session. */
function applyScheduled(s: DemoState) {
  if (!s.autoChangeDone && Date.now() - s.anchor > 4 * 60_000) {
    s.autoChangeDone = true;
    changeGate("SK1622", "B6");
  }
}

const iso = (ms: number) => new Date(ms).toISOString();

function build(seed: DemoSeed, s: DemoState): Flight {
  const fn = seed.airline[0] + seed.number;
  const sched = s.anchor + seed.depOffsetMin * 60_000;
  const delay = seed.delayMin ?? 0;
  const est = sched + delay * 60_000;
  const boarding = est - seed.boardingLeadMin * 60_000;
  const now = Date.now();
  let category: FlightStatusCategory = seed.status ?? (delay >= 15 ? "delayed" : "on-time");
  if (!seed.status) {
    if (now >= est) category = "departed";
    else if (now >= est - 15 * 60_000) category = "gate-closed";
    else if (now >= est - 25 * 60_000) category = "final-call";
    else if (now >= boarding) category = "boarding";
  }
  const text: Record<FlightStatusCategory, string> = {
    scheduled: "Scheduled",
    "on-time": "On time",
    delayed: `Delayed ${delay} min`,
    boarding: "Boarding",
    "final-call": "Final call",
    "gate-closed": "Gate closed",
    departed: "Departed",
    cancelled: "Cancelled",
    diverted: "Diverted",
    unknown: "Unknown",
  };
  const code: Record<FlightStatusCategory, string> = {
    scheduled: "SC", "on-time": "ON", delayed: "DL", boarding: "BD", "final-call": "FC",
    "gate-closed": "GC", departed: "DP", cancelled: "CX", diverted: "DV", unknown: "UN",
  };
  const changes = s.changes.get(fn) ?? [];
  return {
    id: `${fn}-${iso(sched).slice(0, 10)}`,
    flightNumber: fn,
    displayNumber: `${seed.airline[0]} ${seed.number}`,
    airline: { iata: seed.airline[0], name: seed.airline[1] },
    origin: ORIGIN,
    destination: { iata: seed.dest[0], name: seed.dest[1], city: seed.dest[2] },
    terminal: "1",
    gate: s.gates.get(fn) ?? seed.gate,
    scheduledDeparture: iso(sched),
    estimatedDeparture: delay ? iso(est) : null,
    actualDeparture: category === "departed" ? iso(est) : null,
    scheduledArrival: iso(sched + seed.durationMin * 60_000),
    estimatedArrival: delay ? iso(est + seed.durationMin * 60_000) : null,
    boardingTime: iso(boarding),
    boardingTimeSource: "demo",
    status: { code: code[category], text: text[category], category },
    delayMinutes: delay,
    gateRemark: null,
    aircraft: seed.aircraft,
    lastUpdated: iso(changes.length ? new Date(changes[changes.length - 1].at).getTime() : s.anchor),
    gateChanges: changes,
  };
}

export function demoFlights(): Flight[] {
  const s = state();
  applyScheduled(s);
  return SEEDS.map((x) => build(x, s)).sort(
    (a, b) => new Date(a.scheduledDeparture).getTime() - new Date(b.scheduledDeparture).getTime(),
  );
}

export function demoFlight(flightNumber: string): Flight | null {
  const key = flightNumber.toUpperCase().replace(/[\s-]/g, "");
  return demoFlights().find((f) => f.flightNumber === key) ?? null;
}

const ALL_GATES = ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9", "A10", "A11", "A12", "B1", "B2", "B3", "B4", "B5", "B6", "B7", "B8", "B9", "B10", "C1", "C2", "C3", "C4", "C5", "C6"];

/** Simulate an operational gate change (demo only). */
export function changeGate(flightNumber: string, to?: string): Flight | null {
  const s = state();
  const key = flightNumber.toUpperCase().replace(/[\s-]/g, "");
  const seed = SEEDS.find((x) => x.airline[0] + x.number === key);
  if (!seed) return null;
  const from = s.gates.get(key) ?? seed.gate;
  const used = new Set(s.gates.values());
  const target =
    to ??
    ALL_GATES.find((gt) => gt[0] !== from[0] && !used.has(gt) && gt[0] !== "C") ??
    ALL_GATES.find((gt) => gt !== from)!;
  s.gates.set(key, target);
  const list = s.changes.get(key) ?? [];
  list.push({ from, to: target, at: new Date().toISOString() });
  s.changes.set(key, list);
  return build(seed, s);
}
