"use client";
import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import { Plane } from "lucide-react";
import type { Flight } from "@/lib/types";
import type { Trip } from "@/hooks/useTrip";
import { drawPdf417 } from "@/lib/barcode";
import { formatClock } from "@/lib/format";

/**
 * Wallet-style boarding pass. Static facts come from the barcode; live facts
 * (gate, boarding, status) come from the flight status feed when available.
 */
export function BoardingPassCard({
  trip,
  flight,
  airlineName,
  fromCity,
  toCity,
  showBarcode = true,
  className,
}: {
  trip: Trip;
  flight?: Flight | null;
  airlineName?: string | null;
  fromCity?: string | null;
  toCity?: string | null;
  showBarcode?: boolean;
  className?: string;
}) {
  const pass = trip.pass;
  const carrier = trip.flightNumber.match(/^[A-Z0-9]{2}(?=\d)/)?.[0] ?? trip.flightNumber.slice(0, 2);
  const number = trip.flightNumber.slice(carrier.length);
  const from = flight?.origin.iata ?? trip.from ?? "———";
  const to = flight?.destination.iata ?? trip.to ?? "———";
  const gateChanged = Boolean(flight?.gateChanges.length);
  return (
    <div className={clsx("overflow-hidden rounded-[26px] bg-white shadow-float ring-1 ring-black/5", className)}>
      {/* Header */}
      <div className="relative bg-ink px-5 pt-4 pb-5 text-white">
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-semibold tracking-tight text-white/80">{airlineName ?? flight?.airline.name ?? carrier}</p>
          <p className="text-[13px] font-semibold tabular text-white/80">
            {carrier} {number}
          </p>
        </div>
        <div className="mt-3 flex items-end justify-between">
          <Station code={from} city={fromCity ?? flight?.origin.city} />
          <div className="mb-2 flex flex-1 items-center gap-2 px-3 text-white/40">
            <span className="h-px flex-1 bg-white/25" />
            <Plane size={16} className="text-white" />
            <span className="h-px flex-1 bg-white/25" />
          </div>
          <Station code={to} city={toCity ?? flight?.destination.city} align="right" />
        </div>
      </div>

      {/* Fields */}
      <div className="grid grid-cols-4 gap-2 px-5 pt-4">
        <Field label="Gate" value={flight?.gate ?? "—"} highlight={gateChanged} />
        <Field label="Boarding" value={flight?.boardingTime ? formatClock(flight.boardingTime) : "—"} />
        <Field label="Seat" value={pass?.seat ?? "—"} />
        <Field label={pass?.sequence ? "Seq." : "Departs"} value={pass?.sequence ?? (flight ? formatClock(flight.estimatedDeparture ?? flight.scheduledDeparture) : "—")} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 px-5">
        <Field label="Passenger" value={pass?.passengerName ?? "—"} small />
        <Field label={pass ? "Class · Booking" : "Date"} value={pass ? `${pass.cabin} · ${pass.pnr}` : (trip.date ?? "Today")} small align="right" />
      </div>

      {/* Tear line */}
      <div className="relative mt-4 flex items-center">
        <span className="absolute -left-3 size-6 rounded-full bg-canvas" />
        <span className="mx-4 h-px flex-1 border-t border-dashed border-black/15" />
        <span className="absolute -right-3 size-6 rounded-full bg-canvas" />
      </div>

      {showBarcode && pass?.raw ? (
        <div className="px-5 pt-3 pb-4">
          <Pdf417 text={pass.raw} />
          <p className="mt-2 text-center text-[11px] text-faint">Stored only on this device · {pass.source === "sample" ? "Sample pass — not valid for travel" : "Show at security and the gate"}</p>
        </div>
      ) : (
        <p className="px-5 pt-2 pb-4 text-center text-[12px] text-faint">{pass ? "Boarding pass saved on this device." : "Added by flight number — no boarding pass saved."}</p>
      )}
    </div>
  );
}

function Station({ code, city, align }: { code: string; city?: string | null; align?: "right" }) {
  return (
    <div className={clsx("min-w-0", align === "right" && "text-right")}>
      <p className="text-[40px] leading-none font-semibold tracking-[-0.03em] tabular">{code}</p>
      <p className="mt-1 max-w-[120px] truncate text-[12.5px] text-white/65">{city ?? " "}</p>
    </div>
  );
}

function Field({ label, value, highlight, small, align }: { label: string; value: string; highlight?: boolean; small?: boolean; align?: "right" }) {
  return (
    <div className={clsx("min-w-0", align === "right" && "text-right")}>
      <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-faint">{label}</p>
      <p className={clsx("mt-0.5 truncate font-semibold tracking-tight tabular", small ? "text-[14px]" : "text-[20px]", highlight && "text-warn")}>{value}</p>
    </div>
  );
}

function Pdf417({ text }: { text: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    drawPdf417(ref.current, text).catch(() => setFailed(true));
  }, [text]);
  if (failed) return <p className="text-center text-[12px] text-faint">Barcode could not be drawn.</p>;
  return <canvas ref={ref} className="mx-auto block h-auto max-w-full [image-rendering:pixelated]" aria-label="Boarding pass barcode" />;
}
