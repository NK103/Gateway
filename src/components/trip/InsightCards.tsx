"use client";
import clsx from "clsx";
import { useEffect, useState } from "react";
import { BadgeCheck, Clock3, Luggage, MapPin, Plane, Repeat, Utensils, Zap } from "lucide-react";
import type { AirportInfo, ConnectionOption, DurationStats, FlightHistory, FollowerImage, ScheduleInfo, Section } from "@/lib/insights";
import type { Flight, Provenance } from "@/lib/types";
import type { StoredPass } from "@/hooks/useTrip";
import { Card } from "@/components/ui/primitives";
import { SourceBadge } from "@/components/ui/SourceBadge";
import { formatClock, formatMinutes } from "@/lib/format";
import { useNow } from "@/hooks/useNow";

export function CardTitle({ icon, children, meta }: { icon: React.ReactNode; children: React.ReactNode; meta?: Provenance }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <p className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
        <span className="text-muted">{icon}</span>
        {children}
      </p>
      {meta && <SourceBadge meta={meta} showTime={false} />}
    </div>
  );
}

function Unavailable({ section, what }: { section: Section<unknown>; what: string }) {
  return <p className="mt-2 text-[13.5px] leading-snug text-muted">{section.ok ? (section.meta.note ?? `No ${what} available.`) : section.error}</p>;
}

// --- Flight facts: duration, distance, aircraft, schedule ----------------------------

export function FlightFactsCard({
  flight,
  duration,
  schedule,
  distanceKm,
}: {
  flight: Flight | null | undefined;
  duration: Section<DurationStats> | undefined;
  schedule: Section<ScheduleInfo> | undefined;
  distanceKm: number | null | undefined;
}) {
  const d = duration?.ok ? duration.data : null;
  const s = schedule?.ok ? schedule.data : null;
  const facts: [string, string][] = [];
  if (d) facts.push([d.estimated ? "Flight time (est.)" : "Typical flight time", formatMinutes(d.averageMin)]);
  if (d && d.minMin != null && d.maxMin != null) facts.push(["Range", `${formatMinutes(d.minMin)} – ${formatMinutes(d.maxMin)}`]);
  if (distanceKm) facts.push(["Distance", `${distanceKm.toLocaleString()} km`]);
  const aircraft = flight?.aircraft ?? s?.aircraftType;
  if (aircraft) facts.push(["Aircraft", aircraft]);
  if (s?.departureTerminal || flight?.terminal) facts.push(["Departs from", `Terminal ${flight?.terminal ?? s?.departureTerminal}`]);
  if (s?.arrivalTerminal) facts.push(["Arrives at", `Terminal ${s.arrivalTerminal}`]);
  if (s?.std && s?.sta) facts.push(["Scheduled", `${hhmm(s.std)} → ${hhmm(s.sta)}${s.arrivalDayDifference ? ` (+${s.arrivalDayDifference})` : ""}`]);
  const meta = duration?.ok ? duration.meta : undefined;
  return (
    <Card className="p-4">
      <CardTitle icon={<Plane size={16} />} meta={meta}>
        The flight
      </CardTitle>
      {facts.length ? (
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3">
          {facts.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-[11.5px] font-medium text-muted">{k}</dt>
              <dd className="truncate text-[15px] font-semibold tracking-tight">{v}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-2 text-[13.5px] text-muted">No flight facts available.</p>
      )}
      {s && s.daysOfOperation.length > 0 && <DaysOfOperation days={s.daysOfOperation} />}
      {s && s.meals.length > 0 && (
        <div className="mt-3 flex items-start gap-2 rounded-2xl bg-canvas px-3 py-2.5 text-[13px]">
          <Utensils size={14} className="mt-0.5 shrink-0 text-muted" />
          <p className="leading-snug">
            {s.meals.map((m) => (
              <span key={m.cabin} className="mr-2 inline-block">
                <span className="font-semibold">{m.cabin}:</span> {m.service.join(", ") || "—"}
              </span>
            ))}
          </p>
        </div>
      )}
      {schedule?.ok && s && (
        <p className="mt-2.5 flex items-center justify-between text-[11.5px] text-faint">
          Schedule <SourceBadge meta={schedule.meta} showTime={false} />
        </p>
      )}
    </Card>
  );
}

const hhmm = (s: string) => (s.length === 4 ? `${s.slice(0, 2)}:${s.slice(2)}` : s);

function DaysOfOperation({ days }: { days: string[] }) {
  const week = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const set = new Set(days.map((d) => d.toLowerCase()));
  return (
    <div className="mt-3.5">
      <p className="text-[11.5px] font-medium text-muted">Operates</p>
      <div className="mt-1.5 flex gap-1">
        {week.map((d) => (
          <span key={d} className={clsx("grid h-7 flex-1 place-items-center rounded-lg text-[12px] font-semibold", set.has(d.toLowerCase()) ? "bg-ink text-white" : "bg-canvas text-faint")}>
            {d[0]}
          </span>
        ))}
      </div>
    </div>
  );
}

// --- Destination: local time, airport --------------------------------------------------

export function DestinationCard({ section }: { section: Section<AirportInfo> | undefined }) {
  const now = useNow(30_000);
  if (!section) return <Card className="h-[110px] animate-pulse" />;
  const a = section.ok ? section.data : null;
  if (!a) {
    return (
      <Card className="p-4">
        <CardTitle icon={<MapPin size={16} />}>Destination</CardTitle>
        <Unavailable section={section} what="airport information" />
      </Card>
    );
  }
  let local: string | null = null;
  let diff: string | null = null;
  if (a.timezone) {
    try {
      local = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: a.timezone });
      const there = new Date(now.toLocaleString("en-US", { timeZone: a.timezone })).getTime();
      const here = new Date(now.toLocaleString("en-US")).getTime();
      const h = Math.round((there - here) / 3_600_000);
      diff = h === 0 ? "Same time as here" : `${h > 0 ? "+" : ""}${h} h from here`;
    } catch {
      local = null;
    }
  }
  return (
    <Card className="p-4">
      <CardTitle icon={<MapPin size={16} />} meta={section.ok ? section.meta : undefined}>
        {a.city}
      </CardTitle>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[14px] font-medium">{a.name}</p>
          <p className="text-[12.5px] text-muted">
            {[a.iata, a.icao, a.country ?? a.countryCode].filter(Boolean).join(" · ")}
          </p>
        </div>
        {local && (
          <div className="shrink-0 text-right">
            <p className="text-[24px] leading-none font-semibold tracking-tight tabular">{local}</p>
            <p className="mt-1 text-[12px] text-muted">{diff}</p>
          </div>
        )}
      </div>
    </Card>
  );
}

// --- Punctuality (Historical Flight Status API) ------------------------------------------

export function PunctualityCard({ section }: { section: Section<FlightHistory> | undefined }) {
  if (!section) return <Card className="h-[150px] animate-pulse" />;
  const h = section.ok ? section.data : null;
  if (!h || !h.days.length) {
    return (
      <Card className="p-4">
        <CardTitle icon={<BadgeCheck size={16} />}>Punctuality</CardTitle>
        <Unavailable section={section} what="history" />
      </Card>
    );
  }
  const max = Math.max(30, ...h.days.map((d) => d.delayMin ?? 0));
  return (
    <Card className="p-4">
      <CardTitle icon={<BadgeCheck size={16} />} meta={section.ok ? section.meta : undefined}>
        Punctuality · last {h.days.length} days
      </CardTitle>
      <div className="mt-3 flex items-baseline gap-4">
        <p className="text-[30px] leading-none font-semibold tracking-tight tabular">{h.onTimePct != null ? `${h.onTimePct}%` : "—"}</p>
        <p className="text-[13px] leading-snug text-muted">
          on time (≤ 15 min)
          {h.averageDelayMin != null && (
            <>
              <br />
              avg. delay {h.averageDelayMin} min
            </>
          )}
        </p>
      </div>
      <div className="mt-4 flex h-[72px] items-end gap-1.5" role="img" aria-label="Departure delay per day">
        {h.days.map((d) => {
          const v = d.delayMin ?? 0;
          const pct = d.cancelled ? 100 : Math.max(14, (Math.max(0, v) / max) * 100);
          const tone = d.cancelled ? "bg-stop" : v <= 15 ? "bg-go" : v <= 45 ? "bg-warn" : "bg-stop";
          return (
            <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${d.date}: ${d.cancelled ? "cancelled" : `${v} min`}`}>
              <span className="text-[10px] text-faint tabular">{d.cancelled ? "CX" : v > 15 ? `+${v}` : ""}</span>
              <span className={clsx("w-full rounded-md", tone, d.cancelled && "opacity-40")} style={{ height: `${pct * 0.7}%` }} />
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex gap-1.5">
        {h.days.map((d) => (
          <span key={d.date} className="flex-1 text-center text-[10.5px] text-faint">
            {new Date(d.date + "T12:00:00Z").toLocaleDateString([], { weekday: "narrow" })}
          </span>
        ))}
      </div>
    </Card>
  );
}

// --- Alternatives (Flight Connection API) ---------------------------------------------------

export function AlternativesCard({ section, urgent }: { section: Section<ConnectionOption[]> | undefined; urgent: boolean }) {
  const [open, setOpen] = useState(urgent);
  useEffect(() => setOpen(urgent), [urgent]);
  if (!section) return null;
  const list = section.ok ? (section.data ?? []) : [];
  return (
    <Card className={clsx("p-4", urgent && "ring-2 ring-warn/40")}>
      <button onClick={() => setOpen((o) => !o)} className="w-full text-left">
        <CardTitle icon={<Repeat size={16} />} meta={section.ok && list.length ? section.meta : undefined}>
          {urgent ? "Other ways to get there" : "If plans change"}
        </CardTitle>
        {!open && <p className="mt-1 text-[13px] text-muted">{list.length ? `${list.length} alternative${list.length > 1 ? "s" : ""} on this route · tap to show` : "Tap to show"}</p>}
      </button>
      {open &&
        (list.length ? (
          <ul className="mt-3 space-y-2">
            {list.slice(0, 4).map((o, i) => {
              const first = o.legs[0];
              const last = o.legs[o.legs.length - 1];
              return (
                <li key={i} className="rounded-2xl bg-canvas px-3.5 py-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[15px] font-semibold tracking-tight tabular">
                      {formatClock(first.scheduledDeparture)} → {formatClock(last.scheduledArrival)}
                    </p>
                    <span className={clsx("rounded-full px-2 py-0.5 text-[11.5px] font-semibold", o.stops ? "bg-white text-muted" : "bg-go-soft text-go")}>{o.stops ? `${o.stops} stop` : "Direct"}</span>
                  </div>
                  <p className="mt-0.5 text-[12.5px] text-muted">
                    {o.legs.map((l) => `${l.carrier} ${l.flightNumber}`).join(" + ")} · {o.route.replace(/-/g, " → ")}
                    {o.totalMinutes ? ` · ${formatMinutes(o.totalMinutes)}` : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        ) : (
          <Unavailable section={section} what="alternatives" />
        ))}
      {open && list.length > 0 && <p className="mt-2.5 text-[11.5px] text-faint">Schedules only — availability and rebooking depend on your airline.</p>}
    </Card>
  );
}

// --- Flight progress (Flight Follower API, or computed from times) -------------------------------

export function FlightProgressCard({ flight, from, to }: { flight: Flight | null | undefined; from: string; to: string }) {
  const now = useNow(30_000);
  const carrier = flight?.airline.iata;
  const number = flight?.flightNumber.slice(carrier?.length ?? 0);
  const [img, setImg] = useState<{ data: FollowerImage | null; meta?: Provenance; error?: string } | null>(null);
  const dep = flight ? Date.parse(flight.actualDeparture ?? flight.estimatedDeparture ?? flight.scheduledDeparture) : NaN;
  const arr = flight ? Date.parse(flight.estimatedArrival ?? flight.scheduledArrival ?? "") : NaN;
  const airborne = flight?.status.category === "departed" || (Number.isFinite(dep) && now.getTime() > dep);
  useEffect(() => {
    if (!airborne || !carrier || !number) return;
    fetch(`/api/follower?${new URLSearchParams({ from, to, carrier, number })}`)
      .then(async (r) => {
        const j = await r.json();
        setImg(r.ok ? { data: j.data, meta: j.meta } : { data: null, error: j?.error?.message });
      })
      .catch(() => setImg({ data: null, error: "Offline" }));
  }, [airborne, carrier, number, from, to]);

  if (!flight) return null;
  const total = arr - dep;
  const p = Number.isFinite(total) && total > 0 ? Math.min(1, Math.max(0, (now.getTime() - dep) / total)) : 0;
  const phase = !airborne ? "Not departed yet" : p >= 1 ? "Arrived (estimated)" : `${Math.round(p * 100)}% of the way · lands ${formatClock(flight.estimatedArrival ?? flight.scheduledArrival)}`;

  // Arc from left to right; plane positioned along a quadratic curve.
  const x = 24 + p * 252;
  const y = 92 - 4 * 60 * p * (1 - p);
  const angle = Math.atan2(-240 * (1 - 2 * p), 252) * (180 / Math.PI);
  return (
    <Card className="p-4">
      <CardTitle icon={<Clock3 size={16} />} meta={img?.data ? img.meta : undefined}>
        Flight tracker
      </CardTitle>
      {img?.data ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img.data.dataUri} alt={`Map of ${flight.displayNumber} in flight`} className="mt-3 w-full rounded-2xl" />
      ) : (
        <svg viewBox="0 18 300 104" className="mt-2 w-full" aria-label={`Progress ${Math.round(p * 100)}%`}>
          <path d="M24 92 Q150 -28 276 92" fill="none" stroke="#e3e3e8" strokeWidth="2" strokeDasharray="4 5" />
          {p > 0 && <path d="M24 92 Q150 -28 276 92" fill="none" stroke="var(--color-accent)" strokeWidth="2.5" pathLength={1} strokeDasharray={`${p} 1`} />}
          <circle cx="24" cy="92" r="4" fill="var(--color-ink)" />
          <circle cx="276" cy="92" r="4" fill={p >= 1 ? "var(--color-accent)" : "#c7c7cc"} />
          <text x="24" y="118" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--color-ink)">
            {from}
          </text>
          <text x="276" y="118" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--color-ink)">
            {to}
          </text>
          <g transform={`translate(${x} ${y}) rotate(${angle})`}>
            <circle r="10" fill="white" stroke="#e5e5ea" />
            <path d="M-6 0 L6 0 M2 -4 L6 0 L2 4" stroke="var(--color-accent)" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </svg>
      )}
      <p className="mt-1 text-[13.5px] font-medium">{phase}</p>
      <p className="mt-0.5 text-[11.5px] leading-snug text-faint">
        {img?.data
          ? "Map image from the SITA Flight Follower API."
          : airborne && img?.meta?.note
            ? `Estimated from departure and arrival times. ${img.meta.note}`
            : "Estimated from departure and arrival times — not a live position."}
      </p>
    </Card>
  );
}

// --- Pass details -------------------------------------------------------------------------------

export function PassDetailsCard({ pass }: { pass: StoredPass }) {
  const rows: [React.ReactNode, string, string][] = [
    [<BadgeCheck key="b" size={15} />, "Booking reference", pass.pnr],
    [<Plane key="p" size={15} />, "Cabin", `${pass.cabin} (${pass.compartment})`],
  ];
  if (pass.sequence) rows.push([<Clock3 key="s" size={15} />, "Check-in sequence", pass.sequence]);
  if (pass.freeBaggage) rows.push([<Luggage key="l" size={15} />, "Baggage allowance", pass.freeBaggage.replace(/^(\d+)PC$/, "$1 piece(s)").replace(/^(\d+)K$/, "$1 kg")]);
  if (pass.frequentFlyer) rows.push([<BadgeCheck key="f" size={15} />, "Frequent flyer", pass.frequentFlyer]);
  if (pass.fastTrack) rows.push([<Zap key="z" size={15} />, "Fast track", "Eligible"]);
  return (
    <Card className="divide-y divide-hairline px-4">
      {rows.map(([icon, k, v]) => (
        <div key={k} className="flex items-center gap-3 py-3">
          <span className="text-muted">{icon}</span>
          <span className="text-[14px] text-muted">{k}</span>
          <span className="ml-auto text-[14px] font-semibold tabular">{v}</span>
        </div>
      ))}
    </Card>
  );
}
