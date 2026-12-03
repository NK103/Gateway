"use client";
import clsx from "clsx";
import Link from "next/link";
import { ArrowUpRight, Navigation, Plane } from "lucide-react";
import type { Flight, Provenance } from "@/lib/types";
import { formatClock, formatDate } from "@/lib/format";
import { SourceBadge } from "@/components/ui/SourceBadge";
import { StatusPill } from "./StatusPill";
import { GateChangeBanner } from "./GateChangeBanner";
import type { GateChange } from "@/hooks/useFlight";
import type { Readiness } from "@/lib/navigation/readiness";
import { ReadinessLine } from "./Readiness";

/**
 * The traveller's flight, presented like a pass in a wallet:
 * calm, glanceable, with the one action that matters.
 */
export function FlightCard({
  flight,
  meta,
  gateChange,
  readiness,
  navigable,
  className,
}: {
  flight: Flight;
  meta?: Provenance;
  gateChange?: GateChange | null;
  readiness?: Readiness | null;
  navigable: boolean;
  className?: string;
}) {
  const dep = flight.estimatedDeparture ?? flight.scheduledDeparture;
  const delayed = flight.delayMinutes >= 5 && flight.estimatedDeparture;
  return (
    <div className={clsx("overflow-hidden rounded-[26px] bg-white shadow-card ring-1 ring-black/[0.04]", className)}>
      <Link href={`/flights/${flight.flightNumber}`} className="block p-5 pb-4 transition hover:bg-[#fbfbfc]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ink text-[12px] font-bold tracking-tight text-white">
              {flight.airline.iata}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold tracking-tight">{flight.displayNumber}</p>
              <p className="truncate text-[12.5px] text-muted">
                {flight.airline.name} · {formatDate(flight.scheduledDeparture)}
              </p>
            </div>
          </div>
          <StatusPill flight={flight} />
        </div>

        <div className="mt-6 flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[40px] leading-none font-semibold tracking-[-0.03em] tabular">{flight.origin.iata}</p>
            <p className="mt-1.5 truncate text-[13px] text-muted">{flight.origin.city || flight.origin.name}</p>
          </div>
          <div className="mb-5 flex flex-1 items-center gap-2 text-faint">
            <span className="h-px flex-1 bg-gradient-to-r from-transparent to-black/15" />
            <Plane size={16} className="rotate-45 text-ink" strokeWidth={2.2} />
            <span className="h-px flex-1 bg-gradient-to-l from-transparent to-black/15" />
          </div>
          <div className="min-w-0 text-right">
            <p className="text-[40px] leading-none font-semibold tracking-[-0.03em] tabular">{flight.destination.iata}</p>
            <p className="mt-1.5 truncate text-[13px] text-muted">{flight.destination.city || flight.destination.name}</p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-4 gap-2 border-t border-dashed border-black/10 pt-4">
          <Field label="Terminal" value={flight.terminal ?? "—"} />
          <Field label="Gate" value={flight.gate ?? "TBA"} highlight={Boolean(gateChange)} />
          <Field label="Boarding" value={formatClock(flight.boardingTime)} muted={!flight.boardingTime} />
          <Field
            label="Departs"
            value={formatClock(dep)}
            sub={delayed ? <span className="text-warn line-through decoration-1">{formatClock(flight.scheduledDeparture)}</span> : undefined}
          />
        </div>
      </Link>

      {gateChange && (
        <div className="px-4 pb-3">
          <GateChangeBanner change={gateChange} />
        </div>
      )}

      <div className="flex items-center justify-between gap-3 border-t border-hairline bg-[#fafafb] px-5 py-3.5">
        <div className="min-w-0 flex-1">
          {readiness ? (
            <ReadinessLine readiness={readiness} />
          ) : (
            <SourceBadge meta={meta} />
          )}
        </div>
        {navigable ? (
          <Link
            href={`/navigate?flight=${flight.flightNumber}`}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[13.5px] font-semibold tracking-tight text-white transition hover:bg-ink-2 active:scale-[0.98]"
          >
            <Navigation size={14} className="fill-white" />
            Start navigation
          </Link>
        ) : (
          <Link href={`/flights/${flight.flightNumber}`} className="inline-flex shrink-0 items-center gap-1 text-[13.5px] font-semibold text-accent">
            Details <ArrowUpRight size={15} />
          </Link>
        )}
      </div>
    </div>
  );
}

function Field({ label, value, sub, highlight, muted }: { label: string; value: string; sub?: React.ReactNode; highlight?: boolean; muted?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-faint">{label}</p>
      <p className={clsx("mt-1 truncate text-[19px] font-semibold tracking-tight tabular", highlight && "text-warn", muted && "text-faint")}>{value}</p>
      {sub && <p className="text-[11.5px] tabular">{sub}</p>}
    </div>
  );
}
