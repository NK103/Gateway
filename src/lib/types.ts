/**
 * GATEWAY domain model.
 *
 * These types are the contract between the backend integration layer
 * (SITA, OpenStreetMap, demo providers) and the frontend. Providers map
 * their native payloads into these shapes so the UI never depends on a
 * vendor schema.
 */

// ---------------------------------------------------------------------------
// Data provenance — every payload says where it came from.
// ---------------------------------------------------------------------------

/** live = fetched from the upstream API just now; cached = served from cache
 *  (possibly because upstream failed); demo = simulated, never real-time;
 *  reference = static, publicly known facts bundled with the app (codes,
 *  names, time zones) or computed from them — not live, but not invented. */
export type DataSource = "live" | "cached" | "demo" | "reference";

export interface Provenance {
  source: DataSource;
  /** Human-readable provider name, e.g. "SITA Flight Status API". */
  provider: string;
  /** ISO timestamp of when the data was produced / fetched upstream. */
  fetchedAt: string;
  /** True when cached data is served because the upstream call failed. */
  stale?: boolean;
  /** Optional note shown to users (e.g. why demo data is used). */
  note?: string;
}

export interface Envelope<T> {
  data: T;
  meta: Provenance;
}

// ---------------------------------------------------------------------------
// Airport, terminals, indoor map
// ---------------------------------------------------------------------------

export type Zone = "landside" | "airside";

/** Local planar coordinates in metres relative to the airport origin. */
export interface XY {
  x: number;
  y: number;
}

export interface Floor {
  level: number;
  name: string; // e.g. "Level 1"
  shortName: string; // e.g. "L1"
  description: string; // e.g. "Departures · Check-in · Security"
}

export interface Airport {
  id: string;
  name: string;
  iataCode: string;
  country: string;
  city: string;
  /** Geographic anchor used to project local metres to lng/lat. */
  origin: { lng: number; lat: number };
  /** Rotation of the local grid in degrees (clockwise from north). */
  bearing: number;
  terminals: Terminal[];
  isDemo: boolean;
}

export interface Terminal {
  id: string;
  airportId: string;
  name: string;
  floors: Floor[];
}

export type NodeType =
  | "entrance"
  | "corridor"
  | "checkpoint"
  | "gate"
  | "elevator"
  | "escalator"
  | "stairs"
  | "poi";

export interface PathNode {
  id: string;
  terminalId: string;
  floor: number;
  x: number;
  y: number;
  type: NodeType;
  zone: Zone;
  name?: string;
}

export type EdgeKind =
  | "walk"
  | "travelator"
  | "elevator"
  | "escalator"
  | "stairs"
  | "security";

export interface PathEdge {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
  /** Horizontal walking distance in metres (vertical edges: 0). */
  distance: number;
  /** If true the edge can only be traversed source → target. */
  oneway?: boolean;
  accessibility: {
    stepFree: boolean;
    hasStairs: boolean;
  };
}

export interface Gate {
  id: string;
  terminalId: string;
  code: string; // "A7"
  pier: string; // "A"
  floor: number;
  x: number;
  y: number;
  nodeId: string;
  /** Bus gate → passengers are bussed to a remote stand. */
  bus?: boolean;
}

export interface Checkpoint {
  id: string;
  terminalId: string;
  name: string; // "Security A"
  description: string; // "North · near Entrance 1"
  floor: number;
  x: number;
  y: number;
  nodeId: string;
  /** Local opening hours "HH:MM-HH:MM"; undefined = 24h. */
  hours?: string;
}

export type PoiCategory =
  | "toilets"
  | "restaurant"
  | "cafe"
  | "shop"
  | "duty_free"
  | "pharmacy"
  | "information"
  | "lounge"
  | "water"
  | "prayer"
  | "family"
  | "charging"
  | "entrance"
  | "elevator"
  | "escalator"
  | "stairs"
  | "transport";

export interface Poi {
  id: string;
  name: string;
  category: PoiCategory;
  floor: number;
  x: number;
  y: number;
  zone: Zone;
  /** Graph node used for routing to this POI. */
  nodeId: string;
  subtitle?: string;
}

export type AreaKind =
  | "building"
  | "landside"
  | "airside"
  | "security"
  | "pier"
  | "gate-room"
  | "retail"
  | "service"
  | "checkin"
  | "baggage";

export interface Area {
  id: string;
  floor: number;
  kind: AreaKind;
  name?: string;
  /** Polygon ring in local metres (not closed; renderer closes it). */
  ring: XY[];
  /** Optional label anchor. */
  label?: XY;
}

/** Simulated QR markers placed at landmarks for manual positioning. */
export interface QrMarker {
  code: string;
  nodeId: string;
  label: string;
}

export interface AirportMap {
  airport: Airport;
  terminalId: string;
  nodes: PathNode[];
  edges: PathEdge[];
  gates: Gate[];
  checkpoints: Checkpoint[];
  pois: Poi[];
  areas: Area[];
  qrMarkers: QrMarker[];
  /** Default start used when the traveller has not set a position. */
  defaultStartNodeId: string;
  dataNotice: string;
}

// ---------------------------------------------------------------------------
// Flights
// ---------------------------------------------------------------------------

export type FlightStatusCategory =
  | "scheduled"
  | "on-time"
  | "delayed"
  | "boarding"
  | "final-call"
  | "gate-closed"
  | "departed"
  | "cancelled"
  | "diverted"
  | "unknown";

export interface AirportRef {
  iata: string;
  name: string;
  city: string;
}

export interface Flight {
  /** Stable id: `${carrier}${number}-${operationDate}`. */
  id: string;
  flightNumber: string; // "LH1234"
  displayNumber: string; // "LH 1234"
  airline: { iata: string; name: string };
  origin: AirportRef;
  destination: AirportRef;
  terminal: string | null;
  gate: string | null;
  /** Scheduled / estimated / actual departure (ISO 8601 with offset). */
  scheduledDeparture: string;
  estimatedDeparture: string | null;
  actualDeparture: string | null;
  scheduledArrival: string | null;
  estimatedArrival: string | null;
  /** Published boarding time if known. */
  boardingTime: string | null;
  /** Where boardingTime came from. */
  boardingTimeSource: "published" | "gate-remark" | "demo" | null;
  status: { code: string; text: string; category: FlightStatusCategory };
  delayMinutes: number;
  gateRemark: string | null;
  aircraft: string | null;
  lastUpdated: string;
  /** Gate history if the provider exposes it (newest last). */
  gateChanges: { from: string | null; to: string | null; at: string }[];
}

// ---------------------------------------------------------------------------
// Security waiting times
// ---------------------------------------------------------------------------

export type Congestion = "low" | "moderate" | "high" | "closed" | "unknown";

export interface CheckpointWait {
  checkpointId: string;
  name: string;
  waitMinutes: number | null;
  /** Lower / upper bound if the provider supplies a range. */
  rangeMinutes?: [number, number];
  congestion: Congestion;
  open: boolean;
  lastUpdated: string;
}

export interface WaitTimes {
  airportIata: string;
  checkpoints: CheckpointWait[];
}
