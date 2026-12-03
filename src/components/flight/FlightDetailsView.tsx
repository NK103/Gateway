"use client";
import clsx from "clsx";
import Link from "next/link";
import { useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, Check, Compass, Navigation, Plane, Plus, Shuffle } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { Button, Card, Skeleton } from "@/components/ui/primitives";
import { SourceBadge } from "@/components/ui/SourceBadge";
import { useToast } from "@/components/ui/Toast";
import { StatusPill } from "./StatusPill";
import { GateChangeBanner } from "./GateChangeBanner";
import { ReadinessCard } from "./Readiness";
import { useFlight } from "@/hooks/useFlight";
import { useReadiness } from "@/hooks/useReadiness";
import { useTrip } from "@/hooks/useTrip";
import { formatClock, formatDate, relativeAgo } from "@/lib/format";
import { EXPLORER_AIRPORTS } from "@/lib/osm/airports";
import type { Flight } from "@/lib/types";

export function FlightDetailsView({ flightNumber }: { flightNumber: string }) {
  const { flight, meta, error, status, loading, gateChange, reload } = useFlight(flightNumber);
  const { readiness, navigable, atMappedAirport, fromLabel } = useReadiness(flight);
  const { trip, addTrip, removeTrip } = useTrip();
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  const saved = trip?.flightNumber === flightNumber;

  const simulateGateChange = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/demo/gate-change", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ flightNumber }) });
      if (!r.ok) throw new Error();
      reload();
    } catch {
      push({ tone: "info", title: "Could not simulate a gate change" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl pt-4">
        <Link href="/" className="-ml-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[14px] font-medium text-muted hover:text-ink">
          <ArrowLeft size={16} /> Home
        </Link>

        {loading && !flight && (
          <div className="mt-6 space-y-4">
            <Skeleton className="h-10 w-48" />
            <Skeleton className="h-56 rounded-[26px]" />
            <Skeleton className="h-40 rounded-[22px]" />
          </div>
        )}

        {!loading && !flight && (
          <Card className="mt-6 p-8 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-canvas">
              <Plane size={20} className="rotate-45" />
            </span>
            <p className="mt-4 text-[18px] font-semibold tracking-tight">{status === 404 ? `We couldn't find ${flightNumber}` : "Flight information unavailable"}</p>
            <p className="mx-auto mt-1.5 max-w-sm text-[14px] text-muted">{error}</p>
            {status === 404 && meta?.source === "demo" && (
              <p className="mx-auto mt-3 max-w-sm text-[13px] text-faint">
                In demo mode only simulated flights from Gateway International are available — try LH1234, BA917 or KL1772.
              </p>
            )}
            <div className="mt-5 flex justify-center gap-2">
              <Button variant="secondary" onClick={reload}>Try again</Button>
              <Link href="/"><Button>Search again</Button></Link>
            </div>
          </Card>
        )}

        {flight && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-5 space-y-4">
            <header className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="grid size-10 place-items-center rounded-xl bg-ink text-[13px] font-bold text-white">{flight.airline.iata}</span>
                  <div>
                    <h1 className="text-[28px] leading-none font-semibold tracking-[-0.03em]">{flight.displayNumber}</h1>
                    <p className="mt-1 text-[13.5px] text-muted">
                      {flight.airline.name} · {formatDate(flight.scheduledDeparture)}
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <StatusPill flight={flight} />
                <span className="flex items-center gap-1.5 text-[11.5px] text-faint">
                  <SourceBadge meta={meta} showTime={false} /> Updated {relativeAgo(meta?.fetchedAt ?? flight.lastUpdated)}
                </span>
              </div>
            </header>

            {meta?.source === "demo" && (
              <p className="rounded-2xl bg-demo-soft/70 px-4 py-2.5 text-[12.5px] leading-snug text-demo">
                Simulated flight for the Gateway International demo airport. This is not real-time flight information.
              </p>
            )}
            {meta?.stale && <p className="rounded-2xl bg-fill px-4 py-2.5 text-[12.5px] text-muted">{meta.note}</p>}
            {gateChange && <GateChangeBanner change={gateChange} />}

            <RouteCard flight={flight} />

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <Tile label="Terminal" value={flight.terminal ?? "—"} />
              <Tile label="Gate" value={flight.gate ?? "TBA"} accent={Boolean(gateChange)} hint={!flight.gate ? "Not yet assigned" : undefined} />
              <Tile
                label="Boarding"
                value={formatClock(flight.boardingTime)}
                hint={flight.boardingTime ? (flight.boardingTimeSource === "gate-remark" ? "From gate remark" : undefined) : "Not published"}
              />
              <Tile label="Aircraft" value={flight.aircraft ?? "—"} small />
            </div>

            {navigable && readiness && <ReadinessCard readiness={readiness} fromLabel={fromLabel} />}

            {!atMappedAirport && (
              <Card className="flex items-start gap-3.5 p-5">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-canvas">
                  <Compass size={18} />
                </span>
                <div className="text-[14px] leading-snug">
                  <p className="font-semibold">Indoor navigation isn&apos;t available at {flight.origin.iata} yet.</p>
                  <p className="mt-1 text-muted">
                    Routing needs a validated indoor map from the airport operator. Today GATEWAY routes in the Gateway International demo terminal.
                  </p>
                  {EXPLORER_AIRPORTS.some((a) => a.iata === flight.origin.iata) && (
                    <Link href={`/explore?iata=${flight.origin.iata}`} className="mt-2 inline-block font-semibold text-accent">
                      Explore {flight.origin.iata} on OpenStreetMap
                    </Link>
                  )}
                </div>
              </Card>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              {navigable && (
                <Link href={`/navigate?flight=${flight.flightNumber}`}>
                  <Button>
                    <Navigation size={15} className="fill-white" /> Start navigation
                  </Button>
                </Link>
              )}
              <Button variant="secondary" onClick={() => (saved ? removeTrip() : addTrip(flight.flightNumber))}>
                {saved ? <Check size={16} /> : <Plus size={16} />}
                {saved ? "In your trips" : "Add to my trip"}
              </Button>
              {meta?.source === "demo" && (
                <Button variant="plain" onClick={simulateGateChange} disabled={busy} title="Demo only">
                  <Shuffle size={15} /> Simulate gate change
                </Button>
              )}
            </div>
          </motion.div>
        )}
      </div>
    </AppShell>
  );
}

function RouteCard({ flight }: { flight: Flight }) {
  const delayed = flight.delayMinutes > 0 && flight.estimatedDeparture;
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4">
        <Endpoint code={flight.origin.iata} name={flight.origin.name} time={flight.estimatedDeparture ?? flight.scheduledDeparture} sched={delayed ? flight.scheduledDeparture : null} label="Departs" />
        <div className="mt-6 flex flex-1 items-center gap-2 text-faint">
          <span className="h-px flex-1 bg-black/10" />
          <Plane size={16} className="rotate-45 text-ink" />
          <span className="h-px flex-1 bg-black/10" />
        </div>
        <Endpoint code={flight.destination.iata} name={flight.destination.name} time={flight.estimatedArrival ?? flight.scheduledArrival} sched={null} label="Arrives" right />
      </div>
      {delayed && (
        <p className="mt-4 rounded-xl bg-warn-soft px-3.5 py-2 text-[13px] font-medium text-warn">
          Delayed {flight.delayMinutes} min — new departure {formatClock(flight.estimatedDeparture)}
        </p>
      )}
    </Card>
  );
}

function Endpoint({ code, name, time, sched, label, right }: { code: string; name: string; time: string | null; sched: string | null; label: string; right?: boolean }) {
  return (
    <div className={clsx("min-w-0", right && "text-right")}>
      <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-faint">{label}</p>
      <p className="mt-1 text-[34px] leading-none font-semibold tracking-[-0.03em]">{code}</p>
      <p className="mt-1.5 max-w-[150px] truncate text-[12.5px] text-muted">{name}</p>
      <p className="mt-2 text-[17px] font-semibold tabular">
        {formatClock(time)}
        {sched && <span className="ml-1.5 text-[13px] font-medium text-faint line-through">{formatClock(sched)}</span>}
      </p>
    </div>
  );
}

function Tile({ label, value, hint, accent, small }: { label: string; value: string; hint?: string; accent?: boolean; small?: boolean }) {
  return (
    <div className="rounded-[18px] bg-white p-4 shadow-card ring-1 ring-black/[0.04]">
      <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-faint">{label}</p>
      <p className={clsx("mt-1 truncate font-semibold tracking-tight tabular", small ? "text-[14px] leading-6" : "text-[24px]", accent && "text-warn")}>{value}</p>
      {hint && <p className="mt-0.5 text-[11.5px] text-faint">{hint}</p>}
    </div>
  );
}
