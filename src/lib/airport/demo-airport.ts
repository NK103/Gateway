/**
 * GATEWAY demo airport — "Gateway International (GWY)".
 *
 * A fictional, manually defined terminal used whenever no official indoor
 * airport data is available. It is NOT a real airport and is always labelled
 * as a demo environment in the UI.
 *
 * Coordinates are local metres (x → east, y → north) relative to the airport
 * origin. Floors: 0 = Ground (arrivals, rail, Pier C bus gates),
 *                 1 = Departures (check-in, security, Piers A & B).
 */
import type {
  Airport,
  AirportMap,
  Area,
  Checkpoint,
  EdgeKind,
  Gate,
  PathEdge,
  PathNode,
  Poi,
  PoiCategory,
  QrMarker,
  XY,
  Zone,
} from "../types";

const T = "gwy-t1";

const airport: Airport = {
  id: "gwy",
  name: "Gateway International",
  iataCode: "GWY",
  country: "Demo",
  city: "Gateway City",
  origin: { lng: 0.012, lat: 0.008 },
  bearing: 0,
  isDemo: true,
  terminals: [
    {
      id: T,
      airportId: "gwy",
      name: "Terminal 1",
      floors: [
        { level: 0, name: "Ground", shortName: "L0", description: "Arrivals · Rail · Pier C bus gates" },
        { level: 1, name: "Departures", shortName: "L1", description: "Check-in · Security · Piers A & B" },
      ],
    },
  ],
};

// ---------------------------------------------------------------------------
// Builder helpers
// ---------------------------------------------------------------------------

const nodes: PathNode[] = [];
const edges: PathEdge[] = [];
const nodeIndex = new Map<string, PathNode>();

function node(
  id: string,
  floor: number,
  x: number,
  y: number,
  zone: Zone,
  type: PathNode["type"] = "corridor",
  name?: string,
): PathNode {
  const n: PathNode = { id, terminalId: T, floor, x, y, zone, type, name };
  nodes.push(n);
  nodeIndex.set(id, n);
  return n;
}

function edge(a: string, b: string, kind: EdgeKind = "walk", oneway = false) {
  const na = nodeIndex.get(a);
  const nb = nodeIndex.get(b);
  if (!na || !nb) throw new Error(`Unknown node in edge ${a} → ${b}`);
  const vertical = kind === "elevator" || kind === "escalator" || kind === "stairs";
  const distance = vertical ? 0 : Math.hypot(na.x - nb.x, na.y - nb.y);
  edges.push({
    id: `${a}__${b}__${kind}`,
    source: a,
    target: b,
    kind,
    distance: Math.round(distance * 10) / 10,
    oneway,
    accessibility: {
      stepFree: kind !== "stairs" && kind !== "escalator",
      hasStairs: kind === "stairs",
    },
  });
}

/** Chain consecutive nodes with walk edges. */
function chain(ids: string[], kind: EdgeKind = "walk") {
  for (let i = 0; i < ids.length - 1; i++) edge(ids[i], ids[i + 1], kind);
}

/** A vertical core: elevator, escalator and stairs connecting L0 ↔ L1. */
function verticalCore(
  prefix: string,
  zone: Zone,
  at: { x: number; y: number },
  hub0: string,
  hub1: string,
  label: string,
) {
  const parts: { key: "EL" | "ES" | "ST"; kind: EdgeKind; type: PathNode["type"]; dx: number; name: string }[] = [
    { key: "EL", kind: "elevator", type: "elevator", dx: -12, name: `Elevator ${label}` },
    { key: "ES", kind: "escalator", type: "escalator", dx: 0, name: `Escalators ${label}` },
    { key: "ST", kind: "stairs", type: "stairs", dx: 12, name: `Stairs ${label}` },
  ];
  for (const p of parts) {
    const id0 = `${prefix}_${p.key}_0`;
    const id1 = `${prefix}_${p.key}_1`;
    node(id0, 0, at.x + p.dx, at.y, zone, p.type, p.name);
    node(id1, 1, at.x + p.dx, at.y, zone, p.type, p.name);
    edge(id0, id1, p.kind);
    edge(hub0, id0);
    edge(hub1, id1);
  }
}

// ---------------------------------------------------------------------------
// Level 1 — Departures
// ---------------------------------------------------------------------------

// Landside
node("E1", 1, 0, 140, "landside", "entrance", "Entrance 1 · Drop-off North");
node("E2", 1, 0, 40, "landside", "entrance", "Entrance 2 · Drop-off South");
node("LS_N", 1, 60, 140, "landside");
node("LS_C", 1, 60, 85, "landside", "corridor", "Check-in Hall");
node("LS_S", 1, 60, 30, "landside");
node("PRE_A", 1, 106, 145, "landside", "corridor", "Security A queue");
node("PRE_B", 1, 106, 85, "landside", "corridor", "Security B queue");
node("PRE_C", 1, 106, 25, "landside", "corridor", "Security C queue");
edge("E1", "LS_N");
edge("E2", "LS_S");
chain(["LS_N", "LS_C", "LS_S"]);
chain(["PRE_A", "PRE_B", "PRE_C"]);
edge("LS_N", "PRE_A");
edge("LS_C", "PRE_B");
edge("LS_S", "PRE_C");

// Security checkpoints (one-way: landside → airside)
node("SEC_A", 1, 125, 145, "airside", "checkpoint", "Security A");
node("SEC_B", 1, 125, 85, "airside", "checkpoint", "Security B");
node("SEC_C", 1, 125, 25, "airside", "checkpoint", "Security C");
node("POST_A", 1, 144, 145, "airside");
node("POST_B", 1, 144, 85, "airside");
node("POST_C", 1, 144, 25, "airside");
for (const k of ["A", "B", "C"]) {
  edge(`PRE_${k}`, `SEC_${k}`, "security", true);
  edge(`SEC_${k}`, `POST_${k}`, "security", true);
}

// Airside marketplace
node("AS_N", 1, 165, 145, "airside");
node("AS_C", 1, 165, 85, "airside");
node("AS_S", 1, 165, 25, "airside");
node("MK", 1, 210, 85, "airside", "corridor", "Marketplace");
node("MK_N", 1, 210, 130, "airside");
node("MK_S", 1, 210, 40, "airside");
node("PA_0", 1, 262, 130, "airside", "corridor", "Pier A");
node("PB_0", 1, 262, 30, "airside", "corridor", "Pier B");
edge("POST_A", "AS_N");
edge("POST_B", "AS_C");
edge("POST_C", "AS_S");
chain(["AS_N", "AS_C", "AS_S"]);
edge("AS_C", "MK");
edge("AS_N", "MK_N");
edge("AS_S", "MK_S");
chain(["MK_N", "MK", "MK_S"]);
edge("MK_N", "PA_0");
edge("MK_S", "PB_0");
edge("MK", "PA_0");
edge("MK", "PB_0");

// Pier A — gates A1–A12 (odd north, even south), travelators between gate pairs
const gates: Gate[] = [];
const pierAx = [320, 405, 490, 575, 660, 745];
let prev = "PA_0";
pierAx.forEach((x, i) => {
  const id = `PA_${i + 1}`;
  node(id, 1, x, 130, "airside");
  // travelators on the long straight sections after the first gate pair
  edge(prev, id, i >= 1 ? "travelator" : "walk");
  // Keep a regular walking path alongside travelators.
  if (i >= 1) edge(prev, id, "walk");
  prev = id;
  const north = 2 * i + 1;
  const south = 2 * i + 2;
  for (const [num, gy] of [
    [north, 160],
    [south, 100],
  ] as const) {
    const code = `A${num}`;
    const gid = `G_${code}`;
    node(gid, 1, x, gy, "airside", "gate", `Gate ${code}`);
    edge(id, gid);
    gates.push({ id: gid, terminalId: T, code, pier: "A", floor: 1, x, y: gy, nodeId: gid });
  }
});

// Pier B — gates B1–B10 (odd south, even north)
const pierBx = [320, 405, 490, 575, 660];
prev = "PB_0";
pierBx.forEach((x, i) => {
  const id = `PB_${i + 1}`;
  node(id, 1, x, 30, "airside");
  edge(prev, id);
  prev = id;
  const south = 2 * i + 1;
  const north = 2 * i + 2;
  for (const [num, gy] of [
    [south, 0],
    [north, 60],
  ] as const) {
    const code = `B${num}`;
    const gid = `G_${code}`;
    node(gid, 1, x, gy, "airside", "gate", `Gate ${code}`);
    edge(id, gid);
    gates.push({ id: gid, terminalId: T, code, pier: "B", floor: 1, x, y: gy, nodeId: gid });
  }
});

// ---------------------------------------------------------------------------
// Level 0 — Ground
// ---------------------------------------------------------------------------

node("RAIL", 0, 0, 25, "landside", "entrance", "Rail Station");
node("TAXI", 0, 0, 140, "landside", "entrance", "Taxis & Buses");
node("PARK", 0, 90, 170, "landside", "entrance", "Parking P1");
node("L0_N", 0, 60, 140, "landside", "corridor", "Arrivals Hall");
node("L0_C", 0, 60, 85, "landside");
node("L0_S", 0, 60, 30, "landside");
edge("TAXI", "L0_N");
edge("RAIL", "L0_S");
edge("PARK", "L0_N");
chain(["L0_N", "L0_C", "L0_S"]);

// Landside vertical cores
verticalCore("CN", "landside", { x: 60, y: 158 }, "L0_N", "LS_N", "North");
verticalCore("CS", "landside", { x: 60, y: 10 }, "L0_S", "LS_S", "South");

// Airside: core down to the Pier C bus lounge
node("BL", 0, 210, 30, "airside", "corridor", "Bus Gate Lounge");
verticalCore("CA", "airside", { x: 210, y: 10 }, "BL", "MK_S", "Pier C");

// Pier C — bus gates C1–C6 running south
const pierCy = [-30, -80, -130];
prev = "BL";
pierCy.forEach((y, i) => {
  const id = `PC_${i + 1}`;
  node(id, 0, 210, y, "airside");
  edge(prev, id);
  prev = id;
  for (const [num, gx] of [
    [2 * i + 1, 170],
    [2 * i + 2, 250],
  ] as const) {
    const code = `C${num}`;
    const gid = `G_${code}`;
    node(gid, 0, gx, y, "airside", "gate", `Gate ${code}`);
    edge(id, gid);
    gates.push({ id: gid, terminalId: T, code, pier: "C", floor: 0, x: gx, y, nodeId: gid, bus: true });
  }
});

// ---------------------------------------------------------------------------
// Checkpoints
// ---------------------------------------------------------------------------

const checkpoints: Checkpoint[] = [
  { id: "sec-a", terminalId: T, name: "Security A", description: "North · near Entrance 1", floor: 1, x: 125, y: 145, nodeId: "SEC_A" },
  { id: "sec-b", terminalId: T, name: "Security B", description: "Central · Check-in Hall", floor: 1, x: 125, y: 85, nodeId: "SEC_B" },
  { id: "sec-c", terminalId: T, name: "Security C", description: "South · near Entrance 2", floor: 1, x: 125, y: 25, nodeId: "SEC_C", hours: "04:30-23:00" },
];

// ---------------------------------------------------------------------------
// Points of interest — attached to the nearest node on the same floor & zone.
// ---------------------------------------------------------------------------

function nearestNode(floor: number, zone: Zone, p: XY): string {
  let best: PathNode | null = null;
  let bestD = Infinity;
  for (const n of nodes) {
    if (n.floor !== floor || n.zone !== zone) continue;
    if (n.type === "checkpoint" || n.type === "gate") continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  if (!best) throw new Error("No node for POI");
  return best.id;
}

const poiSeed: [string, PoiCategory, number, Zone, number, number, string?][] = [
  // Landside L1
  ["Information", "information", 1, "landside", 40, 100, "Check-in Hall"],
  ["Toilets", "toilets", 1, "landside", 30, 160],
  ["Toilets", "toilets", 1, "landside", 30, 10],
  ["Morning Ritual Coffee", "cafe", 1, "landside", 30, 70, "Coffee · Pastries"],
  ["Pharmacy", "pharmacy", 1, "landside", 85, 160],
  // Airside L1 marketplace
  ["Toilets", "toilets", 1, "airside", 185, 160],
  ["Toilets", "toilets", 1, "airside", 185, 10],
  ["Duty Free", "duty_free", 1, "airside", 190, 110, "Beauty · Spirits · Gifts"],
  ["Linden Brasserie", "restaurant", 1, "airside", 235, 100, "Seasonal kitchen"],
  ["Nord Coffee Bar", "cafe", 1, "airside", 235, 65, "Specialty coffee"],
  ["Newsstand", "shop", 1, "airside", 190, 60, "Books · Travel essentials"],
  ["Water refill", "water", 1, "airside", 175, 95],
  ["Prayer room", "prayer", 1, "airside", 250, 155],
  ["Family room", "family", 1, "airside", 250, 10],
  ["Horizon Lounge", "lounge", 1, "airside", 270, 85, "Level 1 · Marketplace"],
  // Pier A
  ["Toilets", "toilets", 1, "airside", 450, 140],
  ["Toilets", "toilets", 1, "airside", 700, 120],
  ["Pier Café", "cafe", 1, "airside", 530, 120, "Coffee · Sandwiches"],
  ["Charging point", "charging", 1, "airside", 620, 140],
  ["Water refill", "water", 1, "airside", 365, 120],
  // Pier B
  ["Toilets", "toilets", 1, "airside", 450, 40],
  ["Noodle Bar", "restaurant", 1, "airside", 530, 20, "Ramen · Bowls"],
  ["Tech & Travel", "shop", 1, "airside", 365, 40],
  // Ground floor
  ["Toilets", "toilets", 0, "landside", 30, 100],
  ["Arrivals Café", "cafe", 0, "landside", 100, 100],
  ["Car rental", "transport", 0, "landside", 100, 40],
  ["Toilets", "toilets", 0, "airside", 230, 40],
  ["Kiosk", "shop", 0, "airside", 190, -55],
];

const pois: Poi[] = poiSeed.map(([name, category, floor, zone, x, y, subtitle], i) => ({
  id: `poi-${i + 1}`,
  name,
  category,
  floor,
  zone,
  x,
  y,
  subtitle,
  nodeId: nearestNode(floor, zone, { x, y }),
}));

// Entrances and vertical connectors are also exposed as POIs for the map.
for (const n of nodes) {
  if (n.type === "entrance") {
    pois.push({ id: `poi-${n.id}`, name: n.name ?? n.id, category: n.id === "RAIL" ? "transport" : "entrance", floor: n.floor, zone: n.zone, x: n.x, y: n.y, nodeId: n.id });
  }
  if ((n.type === "elevator" || n.type === "escalator" || n.type === "stairs") && n.floor === 1) {
    for (const f of [0, 1]) {
      const id = n.id.replace(/_1$/, `_${f}`);
      pois.push({ id: `poi-${id}`, name: n.name ?? id, category: n.type, floor: f, zone: n.zone, x: n.x, y: n.y, nodeId: id });
    }
  }
}

// ---------------------------------------------------------------------------
// Areas (floor plan polygons)
// ---------------------------------------------------------------------------

const rect = (x0: number, y0: number, x1: number, y1: number): XY[] => [
  { x: x0, y: y0 },
  { x: x1, y: y0 },
  { x: x1, y: y1 },
  { x: x0, y: y1 },
];

const areas: Area[] = [
  // L1 building shell
  { id: "l1-main", floor: 1, kind: "building", ring: rect(0, 0, 280, 170) },
  { id: "l1-pierA", floor: 1, kind: "building", ring: rect(280, 112, 800, 148) },
  { id: "l1-pierB", floor: 1, kind: "building", ring: rect(280, 12, 700, 48) },
  // L1 zones
  { id: "l1-landside", floor: 1, kind: "landside", name: "Check-in Hall", ring: rect(0, 0, 115, 170), label: { x: 32, y: 122 } },
  { id: "l1-security", floor: 1, kind: "security", ring: rect(115, 0, 135, 170) },
  { id: "l1-airside", floor: 1, kind: "airside", name: "Marketplace", ring: rect(135, 0, 280, 170), label: { x: 222, y: 148 } },
  { id: "l1-pierA-z", floor: 1, kind: "pier", name: "Pier A", ring: rect(280, 112, 800, 148), label: { x: 362, y: 142 } },
  { id: "l1-pierB-z", floor: 1, kind: "pier", name: "Pier B", ring: rect(280, 12, 700, 48), label: { x: 362, y: 42 } },
  // Check-in islands
  ...[0, 1, 2, 3].map((i) => ({ id: `ci-${i}`, floor: 1, kind: "checkin" as const, ring: rect(75, 20 + i * 36, 95, 42 + i * 36) })),
  // Retail blocks in the marketplace
  { id: "rt-1", floor: 1, kind: "retail", ring: rect(178, 100, 202, 122) },
  { id: "rt-2", floor: 1, kind: "retail", ring: rect(222, 92, 250, 110) },
  { id: "rt-3", floor: 1, kind: "retail", ring: rect(222, 58, 250, 74) },
  { id: "rt-4", floor: 1, kind: "retail", ring: rect(178, 50, 202, 68) },
];

// Gate holding rooms
for (const g of gates) {
  const w = g.pier === "C" ? 28 : 56;
  const h = g.pier === "C" ? 36 : 24;
  if (g.pier === "A") {
    areas.push({ id: `gr-${g.code}`, floor: 1, kind: "gate-room", ring: g.y > 130 ? rect(g.x - w / 2, 148, g.x + w / 2, 148 + h) : rect(g.x - w / 2, 112 - h, g.x + w / 2, 112) });
  } else if (g.pier === "B") {
    areas.push({ id: `gr-${g.code}`, floor: 1, kind: "gate-room", ring: g.y > 30 ? rect(g.x - w / 2, 48, g.x + w / 2, 48 + h) : rect(g.x - w / 2, 12 - h, g.x + w / 2, 12) });
  } else {
    areas.push({ id: `gr-${g.code}`, floor: 0, kind: "gate-room", ring: g.x < 210 ? rect(180 - w, g.y - h / 2, 180, g.y + h / 2) : rect(240, g.y - h / 2, 240 + w, g.y + h / 2) });
  }
}

// L0
areas.push(
  { id: "l0-main", floor: 0, kind: "building", ring: rect(0, 0, 280, 170) },
  { id: "l0-pierC", floor: 0, kind: "building", ring: rect(180, -160, 240, 0) },
  { id: "l0-arrivals", floor: 0, kind: "landside", name: "Arrivals Hall", ring: rect(0, 0, 150, 170), label: { x: 95, y: 130 } },
  { id: "l0-service", floor: 0, kind: "service", name: "Baggage & services", ring: rect(150, 60, 280, 170), label: { x: 215, y: 115 } },
  { id: "l0-bus", floor: 0, kind: "airside", name: "Bus Gate Lounge", ring: rect(150, 0, 280, 60), label: { x: 250, y: 25 } },
  { id: "l0-pierC-z", floor: 0, kind: "pier", name: "Pier C", ring: rect(180, -160, 240, 0), label: { x: 210, y: -150 } },
  { id: "l0-belt-1", floor: 0, kind: "baggage", ring: rect(20, 40, 40, 70) },
  { id: "l0-belt-2", floor: 0, kind: "baggage", ring: rect(20, 110, 40, 140) },
);

// ---------------------------------------------------------------------------
// Simulated QR markers for manual positioning
// ---------------------------------------------------------------------------

const qrMarkers: QrMarker[] = [
  { code: "GWY-QR-101", nodeId: "E1", label: "Entrance 1 · Drop-off North" },
  { code: "GWY-QR-102", nodeId: "E2", label: "Entrance 2 · Drop-off South" },
  { code: "GWY-QR-103", nodeId: "LS_C", label: "Check-in Hall · Information" },
  { code: "GWY-QR-001", nodeId: "RAIL", label: "Rail Station exit" },
  { code: "GWY-QR-002", nodeId: "L0_N", label: "Arrivals Hall" },
  { code: "GWY-QR-201", nodeId: "MK", label: "Marketplace · centre" },
  { code: "GWY-QR-202", nodeId: "PA_3", label: "Pier A · Gates A5/A6" },
  { code: "GWY-QR-203", nodeId: "PB_2", label: "Pier B · Gates B3/B4" },
  { code: "GWY-QR-004", nodeId: "BL", label: "Bus Gate Lounge" },
];

export const demoAirportMap: AirportMap = {
  airport,
  terminalId: T,
  nodes,
  edges,
  gates,
  checkpoints,
  pois,
  areas,
  qrMarkers,
  defaultStartNodeId: "E1",
  dataNotice:
    "Gateway International (GWY) is a fictional demo airport. Its floor plan, gates, pathways and services were defined manually for demonstration and do not represent a real airport.",
};
