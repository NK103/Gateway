"use client";
import clsx from "clsx";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ChevronRight, CircleDot, Info, Pause, Play, Shuffle, MapPin } from "lucide-react";
import type { AirportMap, PoiCategory, XY } from "@/lib/types";
import { DEFAULT_ROUTE_OPTIONS, nearestNodeOnFloor, type RouteMode, type RouteOptions } from "@/lib/navigation/graph";
import { planJourney } from "@/lib/navigation/planner";
import { buildSteps } from "@/lib/navigation/instructions";
import { computeReadiness } from "@/lib/navigation/readiness";
import { formatClock, formatDistance, formatMinutes, relativeAgo } from "@/lib/format";
import { gateNodeId, useAirportMap, useJourney, useWaitTimes } from "@/hooks/useAirport";
import { useFlight } from "@/hooks/useFlight";
import { usePosition } from "@/hooks/usePosition";
import { useTrip } from "@/hooks/useTrip";
import { useNow } from "@/hooks/useNow";
import { useScreenHeight, useTabBarHeight } from "@/hooks/useScreen";
import { TabBar } from "@/components/shell/TabBar";
import { useWalkPreview } from "@/hooks/useWalkPreview";
import { Segmented, Skeleton } from "@/components/ui/primitives";
import { SourceBadge } from "@/components/ui/SourceBadge";
import { useToast } from "@/components/ui/Toast";
import { StatusPill } from "@/components/flight/StatusPill";
import { GateChangeBanner } from "@/components/flight/GateChangeBanner";
import { ReadinessCard } from "@/components/flight/Readiness";
import { POI_COLOR, POI_LABEL, PoiIcon } from "@/components/map/poi-style";
import { FloorSwitcher } from "./FloorSwitcher";
import { BottomSheet, type SheetSnap } from "./BottomSheet";
import { StepList } from "./StepList";
import { CheckpointOptions } from "./CheckpointOptions";
import { StartPicker } from "./StartPicker";
import { DestinationPicker } from "./DestinationPicker";
import type { MapFocus } from "@/components/map/AirportMapView";

const AirportMapView = dynamic(() => import("@/components/map/AirportMapView").then((m) => m.AirportMapView), {
  ssr: false,
  loading: () => <div className="absolute inset-0 bg-[#e9ebef]" />,
});

type Dest = { kind: "gate"; code: string } | { kind: "poi"; id: string } | { kind: "category"; category: PoiCategory } | null;

export function NavigateView() {
  const params = useSearchParams();
  const router = useRouter();
  const { trip } = useTrip();
  const mapApi = useAirportMap();
  const waitsApi = useWaitTimes();
  const map = mapApi.data;

  const flightParam = params.get("flight");
  const [flightNumber, setFlightNumber] = useState<string | null>(flightParam);
  const [dest, setDest] = useState<Dest>(() => {
    const g = params.get("gate");
    const p = params.get("poi");
    const c = params.get("category") as PoiCategory | null;
    if (g) return { kind: "gate", code: g.toUpperCase() };
    if (p) return { kind: "poi", id: p };
    if (c) return { kind: "category", category: c };
    return null;
  });

  // Fall back to the saved trip when no explicit destination is given.
  useEffect(() => {
    if (!flightParam && !dest && trip && !flightNumber) setFlightNumber(trip.flightNumber);
  }, [flightParam, dest, trip, flightNumber]);

  const { flight, meta: flightMeta, gateChange, reload: reloadFlight } = useFlight(flightNumber);
  const flightMode = Boolean(flightNumber) && !dest;
  const { position, setPosition } = usePosition();
  const now = useNow(30_000);
  const { push } = useToast();

  const [mode, setMode] = useState<RouteMode>("fastest");
  const [pace, setPace] = useState<"normal" | "relaxed">("normal");
  const [forced, setForced] = useState<string | null>(null);
  const options: RouteOptions = useMemo(
    () => ({ ...DEFAULT_ROUTE_OPTIONS, mode, walkingSpeed: pace === "normal" ? 1.3 : 1.0 }),
    [mode, pace],
  );

  const startNodeId = position?.nodeId ?? map?.defaultStartNodeId ?? null;
  const startNode = map?.nodes.find((n) => n.id === startNodeId);

  // Resolve the destination into a target node.
  const target = useMemo(() => {
    if (!map) return null;
    if (flightMode) {
      if (!flight) return null;
      if (flight.origin.iata !== map.airport.iataCode) return { error: `${flight.displayNumber} departs from ${flight.origin.iata}. Indoor navigation is only available at Gateway International.` };
      const nodeId = gateNodeId(map, flight.gate);
      if (!nodeId) return { error: flight.gate ? `Gate ${flight.gate} is not on this map.` : "Your gate hasn't been assigned yet. We'll update the route as soon as it is." };
      const g = map.gates.find((x) => x.nodeId === nodeId)!;
      return { nodeId, title: `Gate ${g.code}`, gate: g.code, point: { x: g.x, y: g.y, floor: g.floor } };
    }
    if (!dest) return null;
    if (dest.kind === "gate") {
      const g = map.gates.find((x) => x.code === dest.code);
      if (!g) return { error: `Gate ${dest.code} doesn't exist here.` };
      return { nodeId: g.nodeId, title: `Gate ${g.code}`, gate: g.code, point: { x: g.x, y: g.y, floor: g.floor } };
    }
    if (dest.kind === "poi") {
      const p = map.pois.find((x) => x.id === dest.id);
      if (!p) return { error: "That place couldn't be found." };
      return { nodeId: p.nodeId, title: p.name, poi: p, point: { x: p.x, y: p.y, floor: p.floor } };
    }
    // Nearest POI of a category — compare real route times, prefer the same side of security.
    if (!startNodeId) return null;
    const start = map.nodes.find((n) => n.id === startNodeId);
    const cands = map.pois.filter((p) => p.category === dest.category);
    let best: { poi: (typeof cands)[number]; secs: number } | null = null;
    for (const p of cands) {
      const plan = planJourney(map, startNodeId, p.nodeId, waitsApi.data?.checkpoints ?? null, options);
      if (plan.totalSeconds == null) continue;
      const penalty = start && p.zone !== start.zone ? 3600 : 0;
      const secs = plan.totalSeconds + penalty;
      if (!best || secs < best.secs) best = { poi: p, secs };
    }
    if (!best) return { error: `No reachable ${POI_LABEL[dest.category].toLowerCase()} found.` };
    return { nodeId: best.poi.nodeId, title: best.poi.name, poi: best.poi, point: { x: best.poi.x, y: best.poi.y, floor: best.poi.floor } };
  }, [map, flightMode, flight, dest, startNodeId, waitsApi.data, options]);

  const targetNodeId = target && "nodeId" in target ? target.nodeId : null;
  const plan = useJourney(map, waitsApi.data, startNodeId, targetNodeId, options, forced);
  const route = plan?.route ?? null;
  const queueMin = plan?.selected?.waitMinutes ?? null;
  const steps = useMemo(() => {
    if (!map || !route) return [];
    const s = buildSteps(map, route, queueMin);
    if (target && "poi" in target && target.poi && s.length) {
      s[s.length - 1] = { ...s[s.length - 1], text: `${target.poi.name} is nearby`, detail: target.poi.subtitle ?? POI_LABEL[target.poi.category] };
    }
    return s;
  }, [map, route, queueMin, target]);

  const readiness = flightMode && flight && route ? computeReadiness(flight, now, route.seconds, queueMin) : null;

  // Floors & camera
  const floors = map?.airport.terminals[0].floors ?? [];
  const [floor, setFloor] = useState(1);
  const fitKey = route ? `${route.nodeIds[0]}>${route.nodeIds[route.nodeIds.length - 1]}:${mode}:${forced}` : undefined;
  useEffect(() => {
    if (startNode) setFloor(startNode.floor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, startNode?.id]);
  const routeFloors = useMemo(() => new Set(route?.legs.map((l) => l.from.floor) ?? []), [route]);

  const [focus, setFocus] = useState<MapFocus | null>(null);
  const { preview, start: startPreview, stop: stopPreview, running } = useWalkPreview(route);
  useEffect(() => {
    if (preview && preview.floor !== floor) setFloor(preview.floor);
  }, [preview, floor]);

  // Layout
  // GATEWAY is a phone app: the map always uses the phone layout (bottom sheet above the tab bar).
  const desktop = false;
  const [snap, setSnap] = useState<SheetSnap>("half");
  const screenH = useScreenHeight();
  const tabbarH = useTabBarHeight();
  const vh = screenH - tabbarH;
  const padding = { top: 100, bottom: tabbarH + (snap === "peek" ? 196 : Math.round(vh * 0.55)), left: 16, right: 64 };

  // Pickers
  const [startOpen, setStartOpen] = useState(false);
  const [destOpen, setDestOpen] = useState(false);
  const [picking, setPicking] = useState(false);

  const onPick = useCallback(
    (p: XY, f: number) => {
      if (!map) return;
      const n = nearestNodeOnFloor(map.nodes, f, p.x, p.y, (x) => x.type !== "checkpoint");
      if (!n) return;
      const named = n.name ?? nearestName(map, n.floor, n.x, n.y);
      setPosition(n.id, "map", named ? `Near ${named}` : "Selected on map");
      setPicking(false);
      push({ tone: "success", title: "Position set", body: named ? `Near ${named}, Level ${f}.` : `Level ${f}.` });
    },
    [map, setPosition, push],
  );

  const simulateGateChange = async () => {
    if (!flightNumber) return;
    await fetch("/api/demo/gate-change", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ flightNumber }) });
    reloadFlight();
  };

  const me = preview
    ? { x: preview.x, y: preview.y, floor: preview.floor, manual: false }
    : startNode
      ? { x: startNode.x, y: startNode.y, floor: startNode.floor, manual: true }
      : null;

  const activeStep = preview ? stepIndexForLeg(steps, route, preview.legIndex) : undefined;

  const panel = map ? (
    <Panel
      map={map}
      flightMode={flightMode}
      flight={flight}
      flightMeta={flightMeta}
      gateChange={gateChange}
      target={target}
      startLabel={position?.label ?? (startNode?.name ? startNode.name : "Default start")}
      startMethod={position?.method ?? "default"}
      startSetAt={position?.setAt}
      onChangeStart={() => setStartOpen(true)}
      onChangeDest={() => setDestOpen(true)}
      plan={plan}
      mode={mode}
      setMode={setMode}
      pace={pace}
      setPace={setPace}
      forced={forced}
      setForced={setForced}
      waitsMeta={waitsApi.meta}
      readiness={readiness}
      steps={steps}
      activeStep={activeStep}
      onStep={(s) => {
        const n = map.nodes.find((x) => x.id === s.nodeId);
        if (n) {
          setFloor(n.floor);
          setFocus({ x: n.x, y: n.y, floor: n.floor, key: Date.now() });
          if (!desktop) setSnap("peek");
        }
      }}
      running={running}
      onPreview={() => {
        if (running) stopPreview();
        else {
          startPreview();
          if (!desktop) setSnap("peek");
        }
      }}
      previewRemaining={preview?.remainingSeconds}
      onSimulateGateChange={flightMode && flightMeta?.source === "demo" ? simulateGateChange : undefined}
      now={now}
    />
  ) : (
    <div className="space-y-3 p-1">
      <Skeleton className="h-24 rounded-[22px]" />
      <Skeleton className="h-40 rounded-[22px]" />
    </div>
  );

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#e9ebef]">
      {map && (
        <AirportMapView
          map={map}
          floor={floor}
          route={route}
          waits={waitsApi.data?.checkpoints}
          me={me}
          dest={target && "point" in target ? target.point ?? null : null}
          activeGate={target && "gate" in target ? target.gate : null}
          highlightPoiIds={target && "poi" in target && target.poi ? [target.poi.id] : []}
          picking={picking}
          onPick={onPick}
          onGateClick={(code) => {
            setDest({ kind: "gate", code });
            setForced(null);
            router.replace(`/navigate?gate=${code}`, { scroll: false });
          }}
          onPoiClick={(poi) => {
            setDest({ kind: "poi", id: poi.id });
            router.replace(`/navigate?poi=${poi.id}`, { scroll: false });
          }}
          focus={focus}
          follow={running}
          padding={padding}
          fitKey={fitKey}
        />
      )}
      {mapApi.error && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center">
          <div>
            <p className="text-[17px] font-semibold">The airport map couldn&apos;t be loaded.</p>
            <p className="mt-1 text-[14px] text-muted">{mapApi.error}</p>
          </div>
        </div>
      )}

      {/* Floor switcher */}
      {map && (
        <div className="absolute right-3 z-20" style={{ top: "calc(var(--safe-top) + 60px)" }}>
          <FloorSwitcher floors={floors} value={floor} onChange={setFloor} routeFloors={routeFloors} />
        </div>
      )}

      {/* Floor caption */}
      {map && (
        <div className="pointer-events-none absolute left-3 z-10" style={{ top: "calc(var(--safe-top) + 60px)" }}>
          <span className="rounded-full bg-white/85 px-3 py-1.5 text-[12px] font-medium text-ink-2 shadow-pill ring-1 ring-black/5 backdrop-blur-xl">
            {floors.find((f) => f.level === floor)?.shortName} · {floors.find((f) => f.level === floor)?.description}
          </span>
        </div>
      )}

      {/* Mobile top bar */}
      {!desktop && (
        <div className="absolute inset-x-3 z-20 flex items-center justify-between" style={{ top: "calc(var(--safe-top) + 6px)" }}>
          <button
            onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
            className="grid size-10 place-items-center rounded-full bg-white/90 shadow-pill ring-1 ring-black/5 backdrop-blur-xl"
            aria-label="Back"
          >
            <ArrowLeft size={18} />
          </button>
          <span className="rounded-full bg-demo-soft/95 px-2.5 py-1 text-[11.5px] font-medium text-demo shadow-pill backdrop-blur-xl">Demo airport · GWY</span>
        </div>
      )}

      {/* Picking banner */}
      <AnimatePresence>
        {picking && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="absolute inset-x-0 z-40 flex justify-center px-4" style={{ top: "calc(var(--safe-top) + 6px)" }}
          >
            <div className="flex items-center gap-3 rounded-full bg-ink py-2 pr-2 pl-4 text-white shadow-float">
              <MapPin size={16} />
              <span className="text-[14px] font-medium">Tap where you are · {floors.find((f) => f.level === floor)?.shortName}</span>
              <button onClick={() => setPicking(false)} className="rounded-full bg-white/15 px-3 py-1 text-[13px] font-semibold">
                Cancel
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Panel */}
      {desktop ? (
        <aside className="absolute top-4 bottom-4 left-4 z-30 flex w-[428px] flex-col overflow-hidden rounded-[28px] bg-white/[0.96] shadow-float ring-1 ring-black/5 backdrop-blur-2xl">
          <div className="flex items-center justify-between px-5 pt-4 pb-2">
            <Link href="/" className="-ml-1.5 flex items-center gap-1 rounded-full px-1.5 py-1 text-[14px] font-medium text-muted hover:text-ink">
              <ArrowLeft size={16} /> Home
            </Link>
            <span className="rounded-full bg-demo-soft px-2.5 py-1 text-[11.5px] font-medium text-demo">Demo airport · GWY</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5">{panel}</div>
        </aside>
      ) : (
        !picking && (
          <BottomSheet snap={snap} onSnapChange={setSnap}>
            {panel}
          </BottomSheet>
        )
      )}

      <TabBar />

      {map && (
        <>
          <StartPicker
            open={startOpen}
            onClose={() => setStartOpen(false)}
            map={map}
            onSet={(id, method, label) => {
              setPosition(id, method, label);
              setStartOpen(false);
              setForced(null);
              push({ tone: "success", title: "Position set", body: label });
            }}
            onPickOnMap={() => {
              setStartOpen(false);
              setPicking(true);
            }}
          />
          <DestinationPicker
            open={destOpen}
            onClose={() => setDestOpen(false)}
            map={map}
            activeGate={target && "gate" in target ? target.gate : null}
            onGate={(code) => {
              setDest({ kind: "gate", code });
              setForced(null);
              setDestOpen(false);
              router.replace(`/navigate?gate=${code}`, { scroll: false });
            }}
            onCategory={(c) => {
              setDest({ kind: "category", category: c });
              setDestOpen(false);
              router.replace(`/navigate?category=${c}`, { scroll: false });
            }}
          />
        </>
      )}
    </div>
  );
}

function nearestName(map: AirportMap, floor: number, x: number, y: number): string | undefined {
  return nearestNodeOnFloor(map.nodes, floor, x, y, (n) => Boolean(n.name) && n.type !== "checkpoint")?.name;
}

function stepIndexForLeg(steps: ReturnType<typeof buildSteps>, route: ReturnType<typeof useJourney> extends infer P ? (P extends { route: infer R } ? R : null) : null, legIndex: number): number | undefined {
  if (!route) return undefined;
  const nodeId = route.legs[legIndex]?.from.id;
  let idx: number | undefined;
  const order = route.nodeIds;
  const pos = order.indexOf(nodeId);
  steps.forEach((s, i) => {
    const p = order.indexOf(s.nodeId);
    if (p !== -1 && p <= pos) idx = i;
  });
  return idx;
}

// ---------------------------------------------------------------------------

type PanelProps = {
  map: AirportMap;
  flightMode: boolean;
  flight: ReturnType<typeof useFlight>["flight"];
  flightMeta: ReturnType<typeof useFlight>["meta"];
  gateChange: ReturnType<typeof useFlight>["gateChange"];
  target: { error: string } | { nodeId: string; title: string; gate?: string; poi?: AirportMap["pois"][number] } | null;
  startLabel: string;
  startMethod: string;
  startSetAt?: string;
  onChangeStart: () => void;
  onChangeDest: () => void;
  plan: ReturnType<typeof useJourney>;
  mode: RouteMode;
  setMode: (m: RouteMode) => void;
  pace: "normal" | "relaxed";
  setPace: (p: "normal" | "relaxed") => void;
  forced: string | null;
  setForced: (id: string | null) => void;
  waitsMeta: ReturnType<typeof useWaitTimes>["meta"];
  readiness: ReturnType<typeof computeReadiness> | null;
  steps: ReturnType<typeof buildSteps>;
  activeStep?: number;
  onStep: (s: ReturnType<typeof buildSteps>[number]) => void;
  running: boolean;
  onPreview: () => void;
  previewRemaining?: number;
  onSimulateGateChange?: () => void;
  now: Date;
};

function Panel(p: PanelProps) {
  const route = p.plan?.route ?? null;
  const total = p.plan?.totalSeconds ?? null;
  const methodLabel: Record<string, string> = {
    default: "Default start — set your position",
    landmark: "Set from a landmark",
    map: "Set on the map",
    qr: "Set by marker scan",
    simulated: "Simulated",
  };

  return (
    <div className="space-y-4">
      {/* Destination */}
      <div className="rounded-[22px] bg-canvas p-4">
        {p.flightMode && p.flight && (
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="truncate text-[13px] font-medium text-muted">
              {p.flight.displayNumber} to {p.flight.destination.city || p.flight.destination.name} · {formatClock(p.flight.estimatedDeparture ?? p.flight.scheduledDeparture)}
            </p>
            <StatusPill flight={p.flight} />
          </div>
        )}
        <button onClick={p.onChangeDest} className="flex w-full items-center justify-between gap-3 text-left">
          <span className="flex min-w-0 items-center gap-3">
            {p.target && "poi" in p.target && p.target.poi ? (
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl text-white" style={{ background: POI_COLOR[p.target.poi.category] }}>
                <PoiIcon category={p.target.poi.category} size={18} />
              </span>
            ) : (
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-ink text-[15px] font-bold text-white">
                {p.target && "gate" in p.target && p.target.gate ? p.target.gate : "?"}
              </span>
            )}
            <span className="min-w-0">
              <span className="block text-[11.5px] font-medium uppercase tracking-[0.06em] text-faint">To</span>
              <span className="block truncate text-[22px] leading-tight font-semibold tracking-tight">
                {p.target && "title" in p.target ? p.target.title : "Choose a destination"}
              </span>
            </span>
          </span>
          <span className="flex shrink-0 items-center text-[13px] font-semibold text-accent">
            Change <ChevronRight size={15} />
          </span>
        </button>
        {p.gateChange && p.flightMode && (
          <div className="mt-3">
            <GateChangeBanner change={p.gateChange} />
          </div>
        )}
        <div className="my-3.5 h-px bg-black/[0.06]" />
        <button onClick={p.onChangeStart} className="flex w-full items-center justify-between gap-3 text-left">
          <span className="flex min-w-0 items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white text-accent shadow-sm ring-1 ring-black/5">
              <CircleDot size={18} />
            </span>
            <span className="min-w-0">
              <span className="block text-[11.5px] font-medium uppercase tracking-[0.06em] text-faint">From</span>
              <span className="block truncate text-[15.5px] font-semibold tracking-tight">{p.startLabel}</span>
              <span className={clsx("block truncate text-[12px]", p.startMethod === "default" ? "text-warn" : "text-muted")}>
                {methodLabel[p.startMethod]}
                {p.startSetAt && p.startMethod !== "default" ? ` · ${relativeAgo(p.startSetAt, p.now)}` : ""}
              </span>
            </span>
          </span>
          <span className="flex shrink-0 items-center text-[13px] font-semibold text-accent">
            Change <ChevronRight size={15} />
          </span>
        </button>
      </div>

      {p.target && "error" in p.target && (
        <div className="flex items-start gap-3 rounded-2xl bg-fill p-4 text-[14px] leading-snug text-ink-2">
          <Info size={17} className="mt-0.5 shrink-0 text-muted" />
          {p.target.error}
        </div>
      )}

      {!p.target && (
        <div className="rounded-2xl border border-dashed border-black/10 p-5 text-center">
          <p className="text-[15px] font-semibold">Where would you like to go?</p>
          <p className="mt-1 text-[13.5px] text-muted">Pick a gate, tap one on the map, or find the nearest café or toilets.</p>
          <button onClick={p.onChangeDest} className="mt-3 h-10 rounded-full bg-ink px-5 text-[14px] font-semibold text-white">
            Choose destination
          </button>
        </div>
      )}

      {p.plan?.error && <div className="rounded-2xl bg-stop-soft p-4 text-[14px] text-stop">{p.plan.error}</div>}

      {/* Summary */}
      {route && total != null && (
        <div>
          <div className="flex items-end justify-between px-1">
            <div>
              <p className="text-[40px] leading-none font-semibold tracking-[-0.035em] tabular">
                {Math.max(1, Math.round(total / 60))}
                <span className="ml-1 text-[18px] font-semibold tracking-tight text-muted">min</span>
              </p>
              <p className="mt-1.5 text-[13.5px] text-muted">
                {formatMinutes(route.seconds / 60)} walk
                {p.plan?.requiresSecurity ? ` · ${p.plan.selected?.waitMinutes == null ? "queue unknown" : `${p.plan.selected.waitMinutes} min security`}` : ""}
                {" · "}
                {formatDistance(route.distance)}
                {route.floorChanges > 0 && ` · ${route.floorChanges} floor change${route.floorChanges > 1 ? "s" : ""}`}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-faint">Arrive</p>
              <p className="text-[19px] font-semibold tabular">{formatClock(new Date(p.now.getTime() + total * 1000).toISOString())}</p>
            </div>
          </div>
          <div className="mt-4 space-y-2">
            <Segmented
              value={p.mode}
              onChange={p.setMode}
              options={[
                { value: "fastest", label: "Fastest" },
                { value: "avoid-stairs", label: "Avoid stairs" },
                { value: "step-free", label: "Step-free" },
              ]}
            />
            <Segmented
              size="sm"
              value={p.pace}
              onChange={p.setPace}
              options={[
                { value: "normal", label: "Normal pace" },
                { value: "relaxed", label: "Relaxed pace" },
              ]}
            />
          </div>
          <button
            onClick={p.onPreview}
            className={clsx(
              "mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold tracking-tight transition active:scale-[0.99]",
              p.running ? "bg-fill text-ink" : "bg-accent text-white hover:brightness-105",
            )}
          >
            {p.running ? <Pause size={16} /> : <Play size={16} className="fill-white" />}
            {p.running ? `Stop preview · ${formatMinutes((p.previewRemaining ?? 0) / 60)} left` : "Preview walk"}
          </button>
          <p className="mt-1.5 text-center text-[11.5px] text-faint">Preview is a simulation, not live positioning.</p>
        </div>
      )}

      {p.readiness && <ReadinessCard compact readiness={p.readiness} fromLabel={p.startLabel} className="!bg-canvas !shadow-none !ring-0" />}

      {p.plan?.requiresSecurity && p.plan.options.length > 0 && (
        <CheckpointOptions
          options={p.plan.options}
          recommendedId={p.plan.recommended?.checkpoint.id}
          selectedId={p.plan.selected?.checkpoint.id}
          forced={Boolean(p.forced)}
          onSelect={p.setForced}
          meta={p.waitsMeta}
        />
      )}

      {p.steps.length > 0 && (
        <div>
          <p className="mb-1.5 px-1 text-[13px] font-semibold uppercase tracking-[0.06em] text-muted">Directions</p>
          <StepList steps={p.steps} activeIndex={p.activeStep} onSelect={p.onStep} />
        </div>
      )}

      {p.onSimulateGateChange && (
        <button onClick={p.onSimulateGateChange} className="flex w-full items-center justify-center gap-2 rounded-full bg-demo-soft py-2.5 text-[13.5px] font-semibold text-demo">
          <Shuffle size={15} /> Simulate gate change (demo)
        </button>
      )}

      <div className="space-y-2 px-1 pt-1">
        {p.flightMode && p.flightMeta && (
          <p className="flex items-center gap-2 text-[11.5px] text-faint">
            Flight data <SourceBadge meta={p.flightMeta} />
          </p>
        )}
        <p className="text-[11.5px] leading-snug text-faint">{p.map.dataNotice}</p>
      </div>
    </div>
  );
}
