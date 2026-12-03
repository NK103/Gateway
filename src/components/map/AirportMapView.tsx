"use client";
import "maplibre-gl/dist/maplibre-gl.css";
import { maplibregl } from "@/lib/maplibre";
import type { GeoJSONSource, Map as MLMap, Marker, MapMouseEvent } from "maplibre-gl";
import { useEffect, useRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ShieldCheck } from "lucide-react";
import type { AirportMap, CheckpointWait, Poi, XY } from "@/lib/types";
import type { Route } from "@/lib/navigation/graph";
import { fromLngLat, toLngLat } from "@/lib/geo";
import { POI_COLOR, PoiIcon } from "./poi-style";
import { congestionColor } from "@/components/security/WaitTimeList";

export interface MapPadding {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface MapFocus {
  x: number;
  y: number;
  floor: number;
  zoom?: number;
  key: number;
}

export interface AirportMapViewProps {
  map: AirportMap;
  floor: number;
  route?: Route | null;
  waits?: CheckpointWait[];
  me?: { x: number; y: number; floor: number; manual: boolean } | null;
  dest?: { x: number; y: number; floor: number } | null;
  activeGate?: string | null;
  highlightPoiIds?: string[];
  picking?: boolean;
  onPick?: (p: XY, floor: number) => void;
  onGateClick?: (code: string) => void;
  onPoiClick?: (poi: Poi) => void;
  focus?: MapFocus | null;
  follow?: boolean;
  padding: MapPadding;
  fitKey?: string;
}

const AREA_STYLE: Record<string, { fill: string; line: string }> = {
  building: { fill: "#ffffff", line: "#d3d7de" },
  landside: { fill: "#ffffff", line: "rgba(0,0,0,0)" },
  airside: { fill: "#f7f9fc", line: "rgba(0,0,0,0)" },
  security: { fill: "#ecf6f0", line: "#cfe6d8" },
  pier: { fill: "#f7f9fc", line: "rgba(0,0,0,0)" },
  "gate-room": { fill: "#f1f3f6", line: "#dde1e7" },
  retail: { fill: "#fbf4ea", line: "#eedfca" },
  checkin: { fill: "#e9ebf0", line: "#dcdfe5" },
  service: { fill: "#efeff2", line: "#e2e3e8" },
  baggage: { fill: "#e4e7ec", line: "#d6dae1" },
};

const ORDER = ["building", "landside", "airside", "pier", "security", "service", "gate-room", "retail", "checkin", "baggage"];

export function AirportMapView(props: AirportMapViewProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const ready = useRef(false);
  const markers = useRef<{ marker: Marker; floor: number; el: HTMLElement; kind: string; id: string }[]>([]);
  const meMarker = useRef<Marker | null>(null);
  const destMarker = useRef<Marker | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const { map: data } = props;

  const ll = (p: XY) => toLngLat(data.airport, p);

  // ---- init -------------------------------------------------------------
  useEffect(() => {
    if (!container.current) return;
    const allPts = data.areas.flatMap((a) => a.ring.map(ll));
    const bounds = allPts.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(allPts[0], allPts[0]));
    const m = new maplibregl.Map({
      container: container.current,
      style: {
        version: 8,
        sources: {},
        layers: [{ id: "bg", type: "background", paint: { "background-color": "#e9ebef" } }],
      },
      bounds,
      fitBoundsOptions: { padding: 40 },
      maxBounds: [
        [bounds.getWest() - 0.01, bounds.getSouth() - 0.01],
        [bounds.getEast() + 0.01, bounds.getNorth() + 0.01],
      ],
      minZoom: 14.5,
      maxZoom: 21,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    });
    m.touchZoomRotate.disableRotation();
    // Phone app: pinch to zoom; no zoom buttons (they would sit under the status bar).
    m.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: "Demo floor plan · GATEWAY" }), "bottom-right");
    mapRef.current = m;

    m.on("load", () => {
      // Floor plan polygons
      const areaFeatures = [...data.areas]
        .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))
        .map((a) => ({
          type: "Feature" as const,
          properties: { floor: a.floor, kind: a.kind, fill: AREA_STYLE[a.kind]?.fill ?? "#fff", line: AREA_STYLE[a.kind]?.line ?? "#ddd" },
          geometry: { type: "Polygon" as const, coordinates: [[...a.ring.map(ll), ll(a.ring[0])]] },
        }));
      m.addSource("areas", { type: "geojson", data: { type: "FeatureCollection", features: areaFeatures } });
      m.addLayer({ id: "shadow-far", type: "fill", source: "areas", filter: ["==", ["get", "kind"], "building"], paint: { "fill-color": "#000", "fill-opacity": 0.035, "fill-translate": [0, 10] } });
      m.addLayer({ id: "shadow-near", type: "fill", source: "areas", filter: ["==", ["get", "kind"], "building"], paint: { "fill-color": "#000", "fill-opacity": 0.06, "fill-translate": [0, 3] } });
      m.addLayer({ id: "areas-fill", type: "fill", source: "areas", paint: { "fill-color": ["get", "fill"] } });
      m.addLayer({ id: "areas-line", type: "line", source: "areas", paint: { "line-color": ["get", "line"], "line-width": 1 } });

      // Walkways (subtle)
      const nodeById = new Map(data.nodes.map((n) => [n.id, n]));
      const walkFeatures = data.edges
        .filter((e) => e.kind === "travelator")
        .map((e) => {
          const a = nodeById.get(e.source)!;
          const b = nodeById.get(e.target)!;
          return {
            type: "Feature" as const,
            properties: { floor: a.floor, kind: e.kind },
            geometry: { type: "LineString" as const, coordinates: [ll(a), ll(b)] },
          };
        });
      m.addSource("walkways", { type: "geojson", data: { type: "FeatureCollection", features: walkFeatures } });
      m.addLayer({
        id: "walkways",
        type: "line",
        source: "walkways",
        layout: { "line-cap": "round" },
        paint: {
          "line-color": "#d5e1f2",
          "line-width": ["interpolate", ["linear"], ["zoom"], 16, 1.5, 19, 7],
        },
      });

      // Route
      m.addSource("route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      m.addLayer({
        id: "route-other",
        type: "line",
        source: "route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#0a6cff", "line-opacity": 0.35, "line-width": 4, "line-dasharray": [0.6, 1.6] },
      });
      m.addLayer({
        id: "route-casing",
        type: "line",
        source: "route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 15, 7, 19, 14] },
      });
      m.addLayer({
        id: "route-line",
        type: "line",
        source: "route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#0a6cff", "line-width": ["interpolate", ["linear"], ["zoom"], 15, 4, 19, 9] },
      });

      createMarkers(m);
      ready.current = true;
      applyFloor(m, propsRef.current.floor);
      updateRoute(m);
      updateCheckpoints();
      updateZoomAttr(m);
    });

    m.on("zoom", () => updateZoomAttr(m));
    m.on("click", (e: MapMouseEvent) => {
      const p = propsRef.current;
      if (p.picking && p.onPick) p.onPick(fromLngLat(data.airport, e.lngLat.lng, e.lngLat.lat), p.floor);
    });

    return () => {
      ready.current = false;
      markers.current = [];
      meMarker.current = null;
      destMarker.current = null;
      m.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  function updateZoomAttr(m: MLMap) {
    const z = m.getZoom();
    if (container.current) container.current.dataset.zoom = z < 16.6 ? "far" : z < 17.6 ? "mid" : "near";
  }

  function createMarkers(m: MLMap) {
    const add = (el: HTMLElement, p: XY, floor: number, kind: string, id: string, anchor: maplibregl.PositionAnchor = "center") => {
      const outer = document.createElement("div");
      outer.className = "gw-marker";
      outer.appendChild(el);
      const marker = new maplibregl.Marker({ element: outer, anchor }).setLngLat(ll(p)).addTo(m);
      markers.current.push({ marker, floor, el, kind, id });
    };

    // Area labels
    for (const a of data.areas) {
      if (!a.name || !a.label) continue;
      const el = document.createElement("div");
      el.className = "gw-label";
      el.textContent = a.name;
      add(el, a.label, a.floor, "label", a.id);
    }

    // POIs
    for (const poi of data.pois) {
      const el = document.createElement("div");
      el.className = "gw-poi";
      el.style.background = POI_COLOR[poi.category];
      el.title = poi.subtitle ? `${poi.name} · ${poi.subtitle}` : poi.name;
      el.innerHTML = renderToStaticMarkup(<PoiIcon category={poi.category} />);
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        propsRef.current.onPoiClick?.(poi);
      });
      add(el, poi, poi.floor, "poi", poi.id);
    }

    // Checkpoints
    for (const cp of data.checkpoints) {
      const el = document.createElement("div");
      el.className = "gw-checkpoint";
      el.dataset.cp = cp.id;
      add(el, { x: cp.x, y: cp.y }, cp.floor, "checkpoint", cp.id);
    }

    // Gates
    for (const g of data.gates) {
      const el = document.createElement("div");
      el.className = "gw-gate";
      el.textContent = g.code;
      el.dataset.gate = g.code;
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        propsRef.current.onGateClick?.(g.code);
      });
      add(el, g, g.floor, "gate", g.code);
    }
  }

  function applyFloor(m: MLMap, floor: number) {
    const f: maplibregl.FilterSpecification = ["==", ["get", "floor"], floor];
    for (const id of ["shadow-far", "shadow-near", "areas-fill", "areas-line"]) {
      const base = id.startsWith("shadow") ? (["all", ["==", ["get", "kind"], "building"], f] as maplibregl.FilterSpecification) : f;
      m.setFilter(id, base);
    }
    m.setFilter("walkways", f);
    m.setFilter("route-line", f);
    m.setFilter("route-casing", f);
    m.setFilter("route-other", ["!=", ["get", "floor"], floor]);
    for (const mk of markers.current) mk.el.parentElement?.classList.toggle("gw-hidden", mk.floor !== floor);
    refreshMeDest();
  }

  function updateRoute(m: MLMap) {
    const src = m.getSource("route") as GeoJSONSource | undefined;
    if (!src) return;
    const r = propsRef.current.route;
    const features: GeoJSON.Feature[] = [];
    if (r) {
      let cur: { floor: number; coords: [number, number][] } | null = null;
      for (const leg of r.legs) {
        if (leg.from.floor !== leg.to.floor) {
          if (cur) features.push(line(cur));
          cur = null;
          continue;
        }
        if (!cur || cur.floor !== leg.from.floor) {
          if (cur) features.push(line(cur));
          cur = { floor: leg.from.floor, coords: [ll(leg.from)] };
        }
        cur.coords.push(ll(leg.to));
      }
      if (cur) features.push(line(cur));
    }
    src.setData({ type: "FeatureCollection", features });
  }

  function line(s: { floor: number; coords: [number, number][] }): GeoJSON.Feature {
    return { type: "Feature", properties: { floor: s.floor }, geometry: { type: "LineString", coordinates: s.coords } };
  }

  function updateCheckpoints() {
    const waits = propsRef.current.waits ?? [];
    for (const mk of markers.current) {
      if (mk.kind !== "checkpoint") continue;
      const cp = data.checkpoints.find((c) => c.id === mk.id)!;
      const w = waits.find((x) => x.checkpointId === mk.id);
      const color = w ? congestionColor(w.congestion) : "#a1a1a6";
      const label = !w ? cp.name : !w.open ? `${cp.name} · Closed` : w.waitMinutes == null ? cp.name : `${cp.name} · ${w.waitMinutes} min`;
      mk.el.innerHTML = `<span class="dot" style="background:${color}">${renderToStaticMarkup(<ShieldCheck strokeWidth={2.6} />)}</span><span class="txt">${label}</span>`;
    }
  }

  function refreshMeDest() {
    const m = mapRef.current;
    if (!m) return;
    const p = propsRef.current;
    if (p.me) {
      if (!meMarker.current) {
        const el = document.createElement("div");
        el.className = "gw-me";
        el.innerHTML = '<div class="ring"></div><div class="core"></div>';
        meMarker.current = new maplibregl.Marker({ element: el }).setLngLat(ll(p.me)).addTo(m);
      }
      const mm = meMarker.current!;
      mm.setLngLat(ll(p.me));
      const el = mm.getElement();
      el.dataset.manual = String(p.me.manual);
      el.style.opacity = p.me.floor === p.floor ? "1" : "0.25";
    } else if (meMarker.current) {
      meMarker.current.remove();
      meMarker.current = null;
    }
    if (p.dest) {
      if (!destMarker.current) {
        const el = document.createElement("div");
        el.className = "gw-dest";
        destMarker.current = new maplibregl.Marker({ element: el }).setLngLat(ll(p.dest)).addTo(m);
      }
      const dm = destMarker.current!;
      dm.setLngLat(ll(p.dest));
      dm.getElement().style.opacity = p.dest.floor === p.floor ? "1" : "0.3";
    } else if (destMarker.current) {
      destMarker.current.remove();
      destMarker.current = null;
    }
  }

  // ---- reactive updates --------------------------------------------------
  useEffect(() => {
    if (ready.current && mapRef.current) applyFloor(mapRef.current, props.floor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.floor]);

  useEffect(() => {
    if (ready.current && mapRef.current) updateRoute(mapRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.route]);

  useEffect(() => {
    if (ready.current) updateCheckpoints();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.waits]);

  useEffect(() => {
    if (ready.current) refreshMeDest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.me, props.dest]);

  useEffect(() => {
    const hl = new Set(props.highlightPoiIds ?? []);
    for (const mk of markers.current) {
      if (mk.kind === "gate") mk.el.dataset.active = String(mk.id === props.activeGate);
      if (mk.kind === "poi") mk.el.style.transform = hl.has(mk.id) ? "scale(1.35)" : "";
    }
  }, [props.activeGate, props.highlightPoiIds]);

  useEffect(() => {
    const el = container.current;
    if (el) el.style.cursor = props.picking ? "crosshair" : "";
    const canvas = mapRef.current?.getCanvas();
    if (canvas) canvas.style.cursor = props.picking ? "crosshair" : "";
  }, [props.picking]);

  // Fit route when a new route is computed.
  useEffect(() => {
    const m = mapRef.current;
    const r = props.route;
    if (!m || !r || r.legs.length === 0) return;
    const run = () => {
      const pts = r.legs.flatMap((l) => [ll(l.from), ll(l.to)]);
      const b = pts.reduce((acc, p) => acc.extend(p), new maplibregl.LngLatBounds(pts[0], pts[0]));
      m.fitBounds(b, { padding: fitPad(m, props.padding, 28), duration: 900, maxZoom: 18.6 });
    };
    if (m.loaded()) run();
    else m.once("load", run);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.fitKey]);

  useEffect(() => {
    const m = mapRef.current;
    const f = props.focus;
    if (!m || !f) return;
    m.flyTo({ center: ll(f), zoom: f.zoom ?? Math.max(m.getZoom(), 18.2), padding: pad(props.padding, 0), duration: 800, essential: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.focus?.key]);

  useEffect(() => {
    const m = mapRef.current;
    if (!m || !props.follow || !props.me) return;
    m.easeTo({ center: ll(props.me), duration: 120, padding: pad(props.padding, 0), easing: (t) => t });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.follow, props.me]);

  return (
    <div className="absolute inset-0">
      <div ref={container} className="h-full w-full" data-zoom="near" />
    </div>
  );
}

/**
 * Padding for fitting a route, clamped so at least ~45% of the canvas stays
 * usable — on a phone the sheet + tab bar can cover most of the screen, and
 * MapLibre silently refuses to fit when padding leaves no room.
 */
function fitPad(m: MLMap, p: MapPadding, extra: number) {
  const { clientWidth: w, clientHeight: h } = m.getContainer();
  const q = pad(p, extra);
  const minH = Math.max(160, h * 0.3);
  const minW = Math.max(160, w * 0.45);
  const vy = q.top + q.bottom;
  if (h - vy < minH && vy > 0) {
    const k = Math.max(0, h - minH) / vy;
    q.top = Math.round(q.top * k);
    q.bottom = Math.round(q.bottom * k);
  }
  const vx = q.left + q.right;
  if (w - vx < minW && vx > 0) {
    const k = Math.max(0, w - minW) / vx;
    q.left = Math.round(q.left * k);
    q.right = Math.round(q.right * k);
  }
  return q;
}

function pad(p: MapPadding, extra: number) {
  return { top: p.top + extra, bottom: p.bottom + extra, left: p.left + extra, right: p.right + extra };
}
