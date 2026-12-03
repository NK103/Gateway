"use client";
import clsx from "clsx";
import { useEffect, useState } from "react";
import { Building2, Map, Plane, ShieldCheck, RotateCcw } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { Card } from "@/components/ui/primitives";
import { usePosition } from "@/hooks/usePosition";
import { useTrip } from "@/hooks/useTrip";
import { useToast } from "@/components/ui/Toast";

interface Status {
  dataMode: string;
  flights: { provider: string; source: string; credentialsConfigured: boolean; baseUrl: string; rateLimit: { remaining: number | null; limit: number | null } };
  waitTimes: { provider: string; source: string; adapterImplemented: boolean };
  maps: { routable: string[]; osmExplorer: { overpassUrl: string; cacheTtlHours: number } };
  sitaProducts: {
    key: string;
    name: string;
    purpose: string;
    baseUrl: string;
    endpoints: string[];
    caveat: string | null;
    enabled: boolean;
    source: "live" | "demo";
    rateLimit: { remaining: number | null; limit: number | null; blockedForSec: number };
  }[];
}

export function StatusView() {
  const [s, setS] = useState<Status | null>(null);
  const { clearPosition } = usePosition();
  const { removeTrip } = useTrip();
  const { push } = useToast();
  useEffect(() => {
    fetch("/api/status").then((r) => r.json()).then(setS).catch(() => undefined);
  }, []);

  return (
    <AppShell back="/" title="Data sources">
      <div className="pt-3">
        <h1 className="text-[34px] leading-tight font-semibold tracking-[-0.03em]">Data sources</h1>
        <p className="mt-1.5 text-[15px] text-muted">GATEWAY always shows where information comes from. Simulated data is never presented as live.</p>

        <div className="mt-8 space-y-3">
          <Source
            icon={<Plane size={18} />}
            title="Flight status"
            state={s?.flights.source === "live" ? "live" : "demo"}
            provider={s?.flights.provider ?? "…"}
            body={
              s?.flights.credentialsConfigured
                ? `Connected to the SITA Flight Status API (${s.flights.baseUrl}) with OAuth2 client credentials. Responses are cached for 60 s and served as “cached” if SITA is unreachable.${s.flights.rateLimit.limit ? ` Rate limit: ${s.flights.rateLimit.remaining}/${s.flights.rateLimit.limit} remaining.` : ""}`
                : "SITA credentials are not configured, so flights are simulated for the demo airport. Add SITA_CLIENT_ID and SITA_CLIENT_SECRET on the server to go live — no frontend changes needed."
            }
          />
          <Source
            icon={<ShieldCheck size={18} />}
            title="Security wait times"
            state={s?.waitTimes.source === "live" ? "live" : "demo"}
            provider={s?.waitTimes.provider ?? "…"}
            body="Simulated queue times from a daily demand model. SITA's wait-time product is not part of the public developer.aero catalog; a documented adapter slot is ready for when the specification and access are provided."
          />
          <Source
            icon={<Building2 size={18} />}
            title="Indoor map & routing"
            state="demo"
            provider="GATEWAY demo airport (GWY)"
            body="A fictional terminal defined by hand: floor plan, 28 gates, 3 checkpoints, vertical cores and a pedestrian graph. Real airports need official indoor data (e.g. IMDF/AMDB) from the operator before routing can be offered."
          />
          <Source
            icon={<Map size={18} />}
            title="OpenStreetMap"
            state="osm"
            provider="Overpass API · OpenFreeMap basemap"
            body={`Real airports in the Explorer use OpenStreetMap data (© OpenStreetMap contributors, ODbL), cached for ${s?.maps.osmExplorer.cacheTtlHours ?? 168} h and rate-limited server-side. It is displayed with a completeness report and is never used for routing.`}
          />
        </div>

        <h2 className="mt-10 mb-1 px-1 text-[13px] font-semibold uppercase tracking-[0.06em] text-muted">SITA APIs</h2>
        <p className="mb-3 px-1 text-[13px] leading-snug text-muted">
          One SITA key pair (OAuth2 client credentials) unlocks every product it is subscribed to. Choose which to call with <code className="text-[12px]">SITA_PRODUCTS</code>.
        </p>
        <Card className="divide-y divide-hairline">
          {(s?.sitaProducts ?? []).map((p) => (
            <details key={p.key} className="group px-4 py-3">
              <summary className="flex cursor-pointer list-none items-center gap-3">
                <span className={clsx("size-2 shrink-0 rounded-full", p.source === "live" ? "bg-go" : "bg-demo")} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-semibold tracking-tight">{p.name.replace("SITA ", "")}</span>
                  <span className="block text-[12.5px] leading-snug text-muted">{p.purpose}</span>
                </span>
                <span className={clsx("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", p.source === "live" ? "bg-go-soft text-go" : "bg-demo-soft text-demo")}>
                  {p.source === "live" ? "Live" : p.enabled ? "Fallback" : "Off"}
                </span>
              </summary>
              <div className="mt-2 space-y-1 pl-5 text-[12px] leading-snug text-muted">
                <p className="break-all">
                  <span className="font-semibold text-ink-2">Base</span> {p.baseUrl}
                </p>
                {p.endpoints.map((e) => (
                  <p key={e} className="break-all font-mono text-[11px]">
                    GET {e}
                  </p>
                ))}
                {p.rateLimit.limit != null && (
                  <p>
                    Rate limit: {p.rateLimit.remaining}/{p.rateLimit.limit} remaining{p.rateLimit.blockedForSec ? ` · paused ${p.rateLimit.blockedForSec}s` : ""}
                  </p>
                )}
                {p.caveat && <p className="text-warn">{p.caveat}</p>}
              </div>
            </details>
          ))}
        </Card>
        <p className="mt-2 px-1 text-[12px] leading-snug text-faint">
          Without credentials: flights, weather, schedule, punctuality, alternatives and the board are simulated for the demo airport only; airport/airline facts come from a small bundled reference table. The flight-status
          notification and advance delay notification APIs need a public webhook endpoint and are documented, not wired, in this prototype.
        </p>

        <h2 className="mt-10 mb-3 px-1 text-[13px] font-semibold uppercase tracking-[0.06em] text-muted">Demo controls</h2>
        <Card className="divide-y divide-hairline">
          <button
            className="flex w-full items-center gap-3 px-5 py-4 text-left text-[15px] font-medium hover:bg-canvas"
            onClick={() => {
              clearPosition();
              push({ tone: "success", title: "Position reset", body: "Routes start from Entrance 1 again." });
            }}
          >
            <RotateCcw size={16} className="text-muted" /> Reset my position
          </button>
          <button
            className="flex w-full items-center gap-3 px-5 py-4 text-left text-[15px] font-medium hover:bg-canvas"
            onClick={() => {
              removeTrip();
              push({ tone: "success", title: "Trip removed" });
            }}
          >
            <RotateCcw size={16} className="text-muted" /> Remove saved flight
          </button>
        </Card>
        <p className="mt-3 px-1 text-[12.5px] text-faint">
          Data mode: <span className="font-semibold">{s?.dataMode ?? "…"}</span>. Demo flight SK 1622 receives an automatic gate change a few minutes into each demo session.
        </p>
      </div>
    </AppShell>
  );
}

function Source({ icon, title, state, provider, body }: { icon: React.ReactNode; title: string; state: "live" | "demo" | "osm"; provider: string; body: string }) {
  return (
    <Card className="p-5">
      <div className="flex items-start gap-3.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-canvas">{icon}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[16px] font-semibold tracking-tight">{title}</p>
            <span
              className={clsx(
                "rounded-full px-2 py-0.5 text-[11.5px] font-medium",
                state === "live" ? "bg-go-soft text-go" : state === "demo" ? "bg-demo-soft text-demo" : "bg-accent-soft text-accent",
              )}
            >
              {state === "live" ? "Live" : state === "demo" ? "Simulated" : "Open data"}
            </span>
          </div>
          <p className="text-[12.5px] text-faint">{provider}</p>
          <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{body}</p>
        </div>
      </div>
    </Card>
  );
}
