"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowRight, ChevronRight, Plus, PlaneTakeoff, ScanLine } from "lucide-react";
import { BoardingPassCard } from "@/components/pass/BoardingPassCard";
import type { Trip } from "@/hooks/useTrip";
import { AppShell } from "@/components/shell/AppShell";
import { SearchBox } from "@/components/search/SearchBox";
import { FlightCard } from "@/components/flight/FlightCard";
import { Card, SectionTitle, Skeleton } from "@/components/ui/primitives";
import { SourceBadge } from "@/components/ui/SourceBadge";
import { WaitTimeRow } from "@/components/security/WaitTimeList";
import { PoiIcon, POI_COLOR, POI_LABEL } from "@/components/map/poi-style";
import { useTrip } from "@/hooks/useTrip";
import { useFlight } from "@/hooks/useFlight";
import { useReadiness } from "@/hooks/useReadiness";
import { useAirportMap, useWaitTimes } from "@/hooks/useAirport";
import { greeting } from "@/lib/format";
import type { PoiCategory } from "@/lib/types";

const fade = (i: number) => ({
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { delay: 0.05 * i, duration: 0.5, ease: [0.2, 0.8, 0.2, 1] as const },
});

export default function HomePage() {
  const [hello, setHello] = useState("Hello.");
  useEffect(() => setHello(greeting()), []);
  const { trip } = useTrip();

  return (
    <AppShell>
      <section className="pt-4">
        <motion.h1 {...fade(0)} className="text-[34px] leading-[1.05] font-semibold tracking-[-0.035em]">
          {hello}
        </motion.h1>
        <motion.p {...fade(1)} className="mt-1.5 text-[15.5px] text-muted">
          From the terminal door to your gate, calmly.
        </motion.p>
        <motion.div {...fade(2)} className="relative z-20 mt-7">
          <SearchBox />
        </motion.div>
      </section>

      <div className="mt-8 grid gap-8">
        <motion.section {...fade(3)} className="space-y-3">
          <SectionTitle>Your flight</SectionTitle>
          {trip ? <TripCard trip={trip} /> : <EmptyTrip />}
        </motion.section>

        <motion.aside {...fade(4)} className="space-y-8">
          <BoardLink />
          <SecuritySnapshot />
          <QuickFind />
        </motion.aside>
      </div>
    </AppShell>
  );
}

function TripCard({ trip }: { trip: Trip }) {
  const flightNumber = trip.flightNumber;
  const { flight, meta, gateChange, loading, error } = useFlight(flightNumber, trip.date);
  const { readiness, navigable } = useReadiness(flight);
  const { removeTrip } = useTrip();
  if (loading && !flight) return <Skeleton className="h-[300px] rounded-[26px]" />;
  if (!flight && trip.pass) {
    // A real boarding pass without live data (e.g. demo mode): still show the pass.
    return (
      <div className="space-y-2">
        <Link href="/trip" className="block">
          <BoardingPassCard trip={trip} showBarcode={false} />
        </Link>
        <p className="px-2 text-[12.5px] text-muted">{error ?? "Live status unavailable for this flight in demo mode."}</p>
      </div>
    );
  }
  if (!flight) {
    return (
      <Card className="p-6">
        <p className="text-[16px] font-semibold">We couldn&apos;t load {flightNumber}.</p>
        <p className="mt-1 text-[14px] text-muted">{error ?? "No flight information is available."}</p>
        <button onClick={removeTrip} className="mt-4 text-[14px] font-semibold text-accent">
          Remove flight
        </button>
      </Card>
    );
  }
  return (
    <div className="space-y-2">
      <FlightCard flight={flight} meta={meta} gateChange={gateChange} readiness={readiness} navigable={navigable} />
      <div className="flex items-center justify-between px-2">
        <SourceBadge meta={meta} />
        <Link href="/trip" className="flex items-center text-[13px] font-semibold text-accent">
          Everything about this trip <ChevronRight size={15} />
        </Link>
      </div>
    </div>
  );
}

function EmptyTrip() {
  const { addTrip } = useTrip();
  return (
    <Card className="p-6">
      <div className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-canvas">
          <Plus size={20} />
        </span>
        <div>
          <p className="text-[17px] font-semibold tracking-tight">Add your flight</p>
          <p className="mt-1 text-[14px] leading-snug text-muted">
            Scan your boarding pass, enter a flight number, or search above.
          </p>
        </div>
      </div>
      <Link href="/pass" className="mt-5 flex h-12 items-center justify-center gap-2 rounded-full bg-accent text-[15px] font-semibold text-white">
        <ScanLine size={18} /> Scan or upload boarding pass
      </Link>
      <p className="mt-4 text-[12.5px] font-medium text-muted">Or try a demo flight</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {[
          ["LH1234", "Munich"],
          ["BA917", "London"],
          ["KL1772", "Amsterdam · bus gate"],
          ["SK1622", "Copenhagen"],
        ].map(([fn, city]) => (
          <button
            key={fn}
            onClick={() => addTrip(fn)}
            className="group inline-flex items-center gap-2 rounded-full bg-canvas px-3.5 py-2 text-[13.5px] font-medium transition hover:bg-fill"
          >
            <span className="font-semibold">{fn.replace(/(\D+)(\d+)/, "$1 $2")}</span>
            <span className="text-muted">{city}</span>
            <ArrowRight size={14} className="text-faint transition group-hover:translate-x-0.5 group-hover:text-ink" />
          </button>
        ))}
      </div>
      <p className="mt-4 text-[12px] text-faint">Demo flights are simulated and clearly labelled.</p>
    </Card>
  );
}

function BoardLink() {
  return (
    <Link href="/board" className="flex items-center gap-3.5 rounded-[22px] bg-white p-4 shadow-card ring-1 ring-black/[0.04] transition active:scale-[0.99]">
      <span className="grid size-10 place-items-center rounded-2xl bg-ink text-white">
        <PlaneTakeoff size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold tracking-tight">Departures & arrivals</span>
        <span className="block text-[13px] text-muted">Live flight board for any airport</span>
      </span>
      <ChevronRight size={18} className="text-faint" />
    </Link>
  );
}

function SecuritySnapshot() {
  const { data, meta, loading } = useWaitTimes();
  const map = useAirportMap().data;
  const open = data?.checkpoints.filter((c) => c.open && c.waitMinutes != null) ?? [];
  const shortest = open.length ? open.reduce((a, b) => (a.waitMinutes! <= b.waitMinutes! ? a : b)) : null;
  return (
    <section className="space-y-3">
      <SectionTitle
        action={
          <Link href="/security" className="flex items-center text-[13px] font-medium text-muted hover:text-ink">
            All <ChevronRight size={15} />
          </Link>
        }
      >
        Security · GWY
      </SectionTitle>
      <Card className="p-2">
        {loading && !data ? (
          <div className="space-y-2 p-2">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : (
          data?.checkpoints.map((w) => (
            <WaitTimeRow
              key={w.checkpointId}
              wait={w}
              description={map?.checkpoints.find((c) => c.id === w.checkpointId)?.description.split(" · ")[0]}
              badge={shortest?.checkpointId === w.checkpointId ? <span className="rounded-full bg-go-soft px-1.5 py-0.5 text-[10.5px] font-semibold text-go">Shortest</span> : undefined}
            />
          ))
        )}
        <div className="flex items-center justify-between px-3.5 pt-1 pb-2">
          <SourceBadge meta={meta} />
          <span className="text-[11.5px] text-faint">Route planner picks the fastest total</span>
        </div>
      </Card>
    </section>
  );
}

function QuickFind() {
  const cats: PoiCategory[] = ["toilets", "cafe", "restaurant", "pharmacy", "lounge", "water"];
  return (
    <section className="space-y-3">
      <SectionTitle>Find nearby</SectionTitle>
      <div className="grid grid-cols-3 gap-2.5">
        {cats.map((c) => (
          <Link
            key={c}
            href={`/navigate?category=${c}`}
            className="flex flex-col items-start gap-3 rounded-[18px] bg-white p-3.5 shadow-card ring-1 ring-black/[0.04] transition hover:-translate-y-0.5"
          >
            <span className="grid size-8 place-items-center rounded-full text-white" style={{ background: POI_COLOR[c] }}>
              <PoiIcon category={c} size={15} />
            </span>
            <span className="text-[13.5px] font-medium tracking-tight">{POI_LABEL[c]}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
