"use client";
import "maplibre-gl/dist/maplibre-gl.css";
import { maplibregl } from "@/lib/maplibre";
import type { GeoJSONSource, Map as MLMap, MapLayerMouseEvent } from "maplibre-gl";
import clsx from "clsx";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, ChevronDown, ChevronUp, Database, Loader2, Navigation } from "lucide-react";
import { EXPLORER_AIRPORTS } from "@/lib/osm/airports";
import type { OsmAirportData, OsmCategory } from "@/lib/osm/transform";
import { useApi } from "@/hooks/useApi";
import { Card } from "@/components/ui/primitives";
import { SourceBadge } from "@/components/ui/SourceBadge";
import { TabBar } from "@/components/shell/TabBar";

const STYLE_URL = process.env.NEXT_PUBLIC_BASEMAP_STYLE_URL || "https://tiles.openfreemap.org/styles/positron";
const FONT = ["Noto Sans Regular"];

export const OSM_COLORS: Record<OsmCategory, string> = {
  terminal: "#0b0b0f",
  gate: "#0a6cff",
  security: "#18975a",
  entrance: "#3a3a3f",
  toilets: "#4f6bd8",
  restaurant: "#e8812a",
  shop: "#d2558f",
  elevator: "#5f6672",
  escalator: "#5f6672",
  stairs: "#5f6672",
  corridor: "#9aa3b2",
  room: "#b7bdc8",
  lounge: "#7f6a4e",
  information: "#2f7ff0",
  other: "#a1a1a6",
};

const LABELS: Partial<Record<OsmCategory, string>> = {
  gate: "Gates",
  security: "Security",
  terminal: "Terminals",
  entrance: "Entrances",
  toilets: "Toilets",
  restaurant: "Food & drink",
  shop: "Shops",
  elevator: "Elevators",
  escalator: "Escalators",
  stairs: "Stairs",
  corridor: "Corridors",
  room: "Rooms & areas",
  lounge: "Lounges",
  information: "Information",
};

export function OsmExplorer() {
  const params = useSearchParams();
  const router = useRouter();
  const iata = (params.get("iata") ?? "ZRH").toUpperCase();
  const known = EXPLORER_AIRPORTS.find((a) => a.iata === iata);
  const api = useApi<OsmAirportData>(`/api/osm/${iata}`);
  const [level, setLevel] = useState<number | "all">("all");
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [basemapError, setBasemapError] = useState(false);

  useEffect(() => setLevel("all"), [iata]);

  useEffect(() => {
    if (!container.current) return;
    const m = new maplibregl.Map({
      container: container.current,
      style: STYLE_URL,
      center: known?.center ?? [8.5555, 47.4582],
      zoom: 14,
      attributionControl: false,
    });
    m.addControl(new maplibregl.AttributionControl({ compact: false, customAttribution: '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a> · <a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a>' }), "bottom-right");
    m.on("error", (e) => {
      if (!m.isStyleLoaded()) setBasemapError(Boolean(e));
    });
    m.on("load", () => {
      m.addSource("osm", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      m.addLayer({ id: "osm-fill", type: "fill", source: "osm", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": ["get", "color"], "fill-opacity": ["case", ["==", ["get", "category"], "terminal"], 0.06, 0.12] } });
      m.addLayer({ id: "osm-outline", type: "line", source: "osm", filter: ["==", ["geometry-type"], "Polygon"], paint: { "line-color": ["get", "color"], "line-width": ["case", ["==", ["get", "category"], "terminal"], 1.6, 0.8], "line-opacity": 0.6 } });
      m.addLayer({ id: "osm-line", type: "line", source: "osm", filter: ["==", ["geometry-type"], "LineString"], paint: { "line-color": ["get", "color"], "line-width": 2, "line-opacity": 0.8 } });
      m.addLayer({
        id: "osm-point",
        type: "circle",
        source: "osm",
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-color": ["get", "color"],
          "circle-radius": ["case", ["==", ["get", "category"], "gate"], 6, 4.5],
          "circle-stroke-color": "#fff",
          "circle-stroke-width": 1.5,
        },
      });
      m.addLayer({
        id: "osm-label",
        type: "symbol",
        source: "osm",
        filter: ["all", ["==", ["get", "category"], "gate"], ["has", "label"]],
        layout: { "text-field": ["get", "label"], "text-font": FONT, "text-size": 11, "text-offset": [0, 1.1], "text-anchor": "top", "text-optional": true },
        paint: { "text-color": "#0b0b0f", "text-halo-color": "#fff", "text-halo-width": 1.4 },
      });
      const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: true, offset: 10 });
      m.on("click", "osm-point", (e: MapLayerMouseEvent) => {
        const f = e.features?.[0];
        if (!f) return;
        const p = f.properties as Record<string, string>;
        const div = document.createElement("div");
        div.style.font = "500 12px/1.4 var(--font-sans)";
        const strong = document.createElement("strong");
        strong.textContent = p.label || LABELS[p.category as OsmCategory] || p.category;
        const small = document.createElement("div");
        small.style.color = "#6e6e73";
        small.textContent = `${p.category}${p.levels && p.levels !== "[]" ? ` · level ${JSON.parse(p.levels).join(", ")}` : ""} · ${p.osmId}`;
        div.append(strong, small);
        popup.setLngLat(e.lngLat).setDOMContent(div).addTo(m);
      });
      setMapReady(true);
    });
    mapRef.current = m;
    return () => {
      m.remove();
      mapRef.current = null;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const data = api.data;
  const levels = data?.quality.levels ?? [];

  const fc = useMemo(() => {
    if (!data) return null;
    return {
      type: "FeatureCollection" as const,
      features: data.features.features
        .filter((f) => level === "all" || f.properties.levels.length === 0 || f.properties.levels.includes(level))
        .map((f) => ({
          ...f,
          properties: { ...f.properties, color: OSM_COLORS[f.properties.category], label: f.properties.ref ?? f.properties.name ?? "", levels: JSON.stringify(f.properties.levels) },
        })),
    };
  }, [data, level]);

  useEffect(() => {
    const m = mapRef.current;
    if (!m || !mapReady || !fc) return;
    (m.getSource("osm") as GeoJSONSource).setData(fc as GeoJSON.FeatureCollection);
  }, [fc, mapReady]);

  // Fly to the airport when it changes.
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !mapReady) return;
    const terminals = data?.features.features.filter((f) => f.properties.category === "terminal" || f.properties.category === "gate") ?? [];
    if (terminals.length) {
      const b = new maplibregl.LngLatBounds();
      for (const f of terminals) {
        const g = f.geometry;
        const coords = g.type === "Point" ? [g.coordinates] : g.type === "LineString" ? g.coordinates : g.coordinates[0];
        coords.forEach((c) => b.extend(c as [number, number]));
      }
      m.fitBounds(b, { padding: { top: 40, bottom: 40, left: 40, right: 40 }, duration: 1000, maxZoom: 17 });
    } else if (data?.airport.center) {
      m.flyTo({ center: [data.airport.center.lon, data.airport.center.lat], zoom: 14 });
    } else if (known) {
      m.flyTo({ center: known.center, zoom: 14 });
    }
  }, [data, mapReady, known]);

  const q = data?.quality;
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="fixed inset-0 bg-[#f2f2f4]">
      <div className="absolute inset-0" style={{ bottom: "var(--tabbar-h)" }}>
        <div ref={container} className="h-full w-full" />
      </div>

      {/* Top bar: always a way back */}
      <div className="absolute inset-x-3 z-20 flex items-center justify-between" style={{ top: "calc(var(--safe-top) + 6px)" }}>
        <button
          onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
          className="grid size-10 place-items-center rounded-full bg-white/90 shadow-pill ring-1 ring-black/5 backdrop-blur-xl"
          aria-label="Back"
        >
          <ArrowLeft size={18} />
        </button>
        <span className="rounded-full bg-white/90 px-3 py-1.5 text-[12px] font-semibold text-ink-2 shadow-pill ring-1 ring-black/5 backdrop-blur-xl">OSM Explorer</span>
      </div>

      <aside
        className={clsx(
          "absolute inset-x-3 z-10 overflow-y-auto overscroll-contain rounded-[26px] bg-white/[0.96] p-5 shadow-float ring-1 ring-black/5 backdrop-blur-2xl transition-[max-height] duration-300",
          collapsed ? "max-h-[148px] overflow-hidden" : "max-h-[56%]",
        )}
        style={{ bottom: "calc(var(--tabbar-h) + 10px)" }}
      >
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.03em]">{data?.airport.name ?? known?.name ?? iata}</h1>
          <button onClick={() => setCollapsed((c) => !c)} className="grid size-8 shrink-0 place-items-center rounded-full bg-fill" aria-label={collapsed ? "Expand panel" : "Collapse panel"}>
            {collapsed ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>
        <p className="mt-1 text-[13.5px] text-muted">What OpenStreetMap knows about this airport today.</p>

        <div className="no-scrollbar -mx-5 mt-4 flex gap-1.5 overflow-x-auto px-5">
          {EXPLORER_AIRPORTS.map((a) => (
            <button
              key={a.iata}
              onClick={() => router.replace(`/explore?iata=${a.iata}`, { scroll: false })}
              className={clsx("shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold transition", a.iata === iata ? "bg-ink text-white" : "bg-fill text-ink hover:bg-[#e7e7ea]")}
            >
              {a.iata}
            </button>
          ))}
        </div>

        {api.loading && (
          <div className="mt-5 flex items-start gap-3 rounded-2xl bg-canvas p-4">
            <Loader2 size={18} className="mt-0.5 shrink-0 animate-spin text-muted" />
            <p className="text-[13.5px] leading-snug text-muted">
              Querying OpenStreetMap via the Overpass API… The first request for an airport can take up to a minute. Results are cached.
            </p>
          </div>
        )}
        {api.error && (
          <div className="mt-5 flex items-start gap-3 rounded-2xl bg-stop-soft p-4 text-stop">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            <div className="text-[13.5px] leading-snug">
              <p className="font-semibold">OpenStreetMap data unavailable</p>
              <p className="mt-0.5">{api.error}</p>
              <button onClick={api.reload} className="mt-2 font-semibold underline">
                Try again
              </button>
            </div>
          </div>
        )}
        {basemapError && <p className="mt-3 text-[12px] text-faint">Basemap tiles could not be loaded; OSM features are still shown.</p>}

        {q && (
          <>
            <div className="mt-5 flex items-center gap-4 rounded-2xl bg-canvas p-4">
              <ScoreRing score={q.score} />
              <div className="min-w-0">
                <p className="text-[15px] font-semibold tracking-tight">
                  {q.verdict === "rich" ? "Rich indoor data" : q.verdict === "partial" ? "Partial indoor data" : q.verdict === "sparse" ? "Sparse indoor data" : "No indoor data"}
                </p>
                <p className="mt-0.5 text-[12.5px] leading-snug text-muted">Wayfinding completeness (heuristic). Not routable in GATEWAY — OSM is shown for exploration only.</p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <Stat label="Gates" value={q.gates} sub={q.gates ? `${q.gatesWithRef} numbered` : undefined} />
              <Stat label="Security" value={q.securityCheckpoints} />
              <Stat label="Walkways" value={q.walkwaySegments} />
            </div>

            {levels.length > 1 && (
              <div className="mt-4">
                <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">Level</p>
                <div className="flex flex-wrap gap-1.5">
                  {(["all", ...levels] as const).map((l) => (
                    <button
                      key={String(l)}
                      onClick={() => setLevel(l)}
                      className={clsx("rounded-full px-3 py-1 text-[12.5px] font-semibold", level === l ? "bg-ink text-white" : "bg-fill")}
                    >
                      {l === "all" ? "All" : `L${l}`}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4">
              <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">Mapped features</p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                {Object.entries(q.byCategory)
                  .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
                  .map(([cat, n]) => (
                    <p key={cat} className="flex items-center justify-between text-[13px]">
                      <span className="flex items-center gap-2">
                        <span className="size-2 rounded-full" style={{ background: OSM_COLORS[cat as OsmCategory] }} />
                        {LABELS[cat as OsmCategory] ?? "Other"}
                      </span>
                      <span className="font-semibold tabular">{n}</span>
                    </p>
                  ))}
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-dashed border-black/10 p-4">
              <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">Limitations</p>
              <ul className="mt-1.5 space-y-1 text-[12.5px] leading-snug text-ink-2">
                {q.limitations.map((l) => (
                  <li key={l}>· {l}</li>
                ))}
              </ul>
            </div>
          </>
        )}

        <Card className="mt-4 flex items-center gap-3 !rounded-2xl !shadow-none p-3.5 ring-black/5">
          <Navigation size={16} className="shrink-0 text-accent" />
          <p className="text-[12.5px] leading-snug text-muted">
            Turn-by-turn routing is available in the{" "}
            <Link href="/navigate" className="font-semibold text-accent">
              Gateway International demo
            </Link>
            .
          </p>
        </Card>

        <div className="mt-4 flex items-start gap-2 text-[11.5px] leading-snug text-faint">
          <Database size={13} className="mt-0.5 shrink-0" />
          <p>
            Data © OpenStreetMap contributors, available under the{" "}
            <a className="underline" href="https://opendatacommons.org/licenses/odbl/" target="_blank" rel="noreferrer">
              Open Database License
            </a>
            . {data?.osmTimestamp && `OSM snapshot ${new Date(data.osmTimestamp).toLocaleDateString()}. `}
            <SourceBadge meta={api.meta} className="ml-0.5 align-middle" />
          </p>
        </div>
      </aside>
      <TabBar />
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className="rounded-2xl bg-canvas px-3 py-2.5">
      <p className="text-[11.5px] font-medium text-muted">{label}</p>
      <p className="text-[20px] font-semibold tracking-tight tabular">{value}</p>
      {sub && <p className="text-[11px] text-faint">{sub}</p>}
    </div>
  );
}

function ScoreRing({ score }: { score: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const color = score >= 70 ? "#18975a" : score >= 35 ? "#d38a12" : "#d12f24";
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" className="shrink-0">
      <circle cx="28" cy="28" r={r} fill="none" stroke="#e8e8ec" strokeWidth="5" />
      <circle cx="28" cy="28" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} transform="rotate(-90 28 28)" />
      <text x="28" y="32.5" textAnchor="middle" fontSize="14" fontWeight="600" fill="#0b0b0f">
        {score}
      </text>
    </svg>
  );
}
