"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { AlertCircle, ChevronRight, Navigation, ScanLine, ShieldCheck, Timer } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { Button, Card, SectionTitle, Skeleton } from "@/components/ui/primitives";
import { SourceBadge } from "@/components/ui/SourceBadge";
import { BoardingPassCard } from "@/components/pass/BoardingPassCard";
import { StatusPill } from "@/components/flight/StatusPill";
import { GateChangeBanner } from "@/components/flight/GateChangeBanner";
import { ReadinessCard } from "@/components/flight/Readiness";
import { WeatherCard } from "./WeatherCard";
import { AlternativesCard, DestinationCard, FlightFactsCard, FlightProgressCard, PassDetailsCard, PunctualityCard } from "./InsightCards";
import { useTrip } from "@/hooks/useTrip";
import { useFlight } from "@/hooks/useFlight";
import { useReadiness } from "@/hooks/useReadiness";
import { useInsights } from "@/hooks/useInsights";
import { useWaitTimes } from "@/hooks/useAirport";
import { formatClock } from "@/lib/format";
import { useNow } from "@/hooks/useNow";

const fade = (i: number) => ({
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { delay: 0.04 * i, duration: 0.45, ease: [0.2, 0.8, 0.2, 1] as const },
});

/** Everything about the traveller's trip, on one screen. */
export function TripView() {
  const { trip } = useTrip();
  const { flight, meta, gateChange, loading, error } = useFlight(trip?.flightNumber, trip?.date);
  const { readiness, navigable, fromLabel } = useReadiness(flight);
  const now = useNow(30_000);

  const carrier = trip?.flightNumber.match(/^[A-Z0-9]{2}(?=\d)/)?.[0] ?? null;
  const number = carrier ? trip!.flightNumber.slice(2) : null;
  const from = flight?.origin.iata ?? trip?.from ?? null;
  const to = flight?.destination.iata ?? trip?.to ?? null;
  const insights = useInsights(
    carrier && number && from && to ? { carrier, number, from, to, date: trip?.date, departure: flight?.estimatedDeparture ?? flight?.scheduledDeparture } : null,
  );
  const ins = insights.data;
  const waits = useWaitTimes().data;

  if (!trip) {
    return (
      <AppShell back="/" title="My trip">
        <Card className="mt-6 p-6 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-canvas">
            <ScanLine size={20} />
          </span>
          <p className="mt-3 text-[18px] font-semibold tracking-tight">No trip yet</p>
          <p className="mt-1 text-[14px] text-muted">Scan or upload your boarding pass, or enter a flight number.</p>
          <Link href="/pass">
            <Button className="mt-5">Add boarding pass</Button>
          </Link>
        </Card>
      </AppShell>
    );
  }

  const airlineName = ins?.airline.ok ? ins.airline.data?.name : null;
  const fromCity = ins?.origin.ok ? ins.origin.data?.city : null;
  const toCity = ins?.destination.ok ? ins.destination.data?.city : null;
  const urgent = Boolean(flight && (flight.status.category === "cancelled" || flight.delayMinutes >= 30 || readiness?.level === "at-risk"));
  const minsToDep = flight ? Math.round((Date.parse(flight.estimatedDeparture ?? flight.scheduledDeparture) - now.getTime()) / 60_000) : null;
  const shortestWait = waits?.checkpoints.filter((c) => c.open && c.waitMinutes != null).sort((a, b) => a.waitMinutes! - b.waitMinutes!)[0];

  return (
    <AppShell back title="My trip">
      <div className="space-y-4 pt-2">
        <motion.div {...fade(0)}>
          <BoardingPassCard trip={trip} flight={flight} airlineName={airlineName} fromCity={fromCity} toCity={toCity} />
        </motion.div>

        {gateChange && flight && (
          <motion.div {...fade(1)}>
            <GateChangeBanner change={gateChange} />
          </motion.div>
        )}

        {/* Live status */}
        <motion.div {...fade(1)}>
          {loading && !flight ? (
            <Skeleton className="h-[120px] rounded-[22px]" />
          ) : flight ? (
            <Card className="p-4">
              <div className="flex items-center justify-between">
                <p className="text-[15px] font-semibold tracking-tight">Status</p>
                <StatusPill flight={flight} />
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <Metric label="Departs" value={formatClock(flight.estimatedDeparture ?? flight.scheduledDeparture)} sub={flight.delayMinutes >= 5 ? `was ${formatClock(flight.scheduledDeparture)}` : "On schedule"} warn={flight.delayMinutes >= 5} />
                <Metric label="Gate" value={flight.gate ?? "TBA"} sub={flight.terminal ? `Terminal ${flight.terminal}` : undefined} warn={Boolean(gateChange)} />
                <Metric label="In" value={minsToDep != null && minsToDep > 0 ? (minsToDep < 60 ? `${minsToDep} min` : `${Math.floor(minsToDep / 60)}h ${minsToDep % 60}m`) : "—"} sub={flight.boardingTime ? `Boards ${formatClock(flight.boardingTime)}` : undefined} />
              </div>
              <div className="mt-3 flex items-center justify-between">
                <SourceBadge meta={meta} />
                <Link href={`/flights/${flight.flightNumber}`} className="flex items-center text-[13px] font-medium text-muted">
                  Details <ChevronRight size={15} />
                </Link>
              </div>
            </Card>
          ) : (
            <Card className="flex items-start gap-3 p-4">
              <AlertCircle size={18} className="mt-0.5 shrink-0 text-warn" />
              <div>
                <p className="text-[15px] font-semibold tracking-tight">Live status unavailable</p>
                <p className="mt-0.5 text-[13.5px] leading-snug text-muted">
                  {error ??
                    (meta?.source === "demo"
                      ? `${trip.flightNumber} isn't one of the simulated demo flights. Connect SITA credentials to see live status for real flights — nothing is guessed in the meantime.`
                      : "No live information was found for this flight and date.")}
                </p>
              </div>
            </Card>
          )}
        </motion.div>

        {/* Getting to the gate */}
        {flight && navigable && (
          <motion.div {...fade(2)} className="space-y-3">
            {readiness && <ReadinessCard readiness={readiness} fromLabel={fromLabel} compact />}
            <div className="grid grid-cols-2 gap-2">
              <Link href={`/navigate?flight=${flight.flightNumber}`} className="flex h-12 items-center justify-center gap-2 rounded-full bg-accent text-[15px] font-semibold text-white">
                <Navigation size={17} /> Go to gate
              </Link>
              <Link href="/security" className="flex h-12 items-center justify-center gap-2 rounded-full bg-white text-[15px] font-semibold shadow-card ring-1 ring-black/[0.04]">
                <ShieldCheck size={17} /> {shortestWait ? `${shortestWait.waitMinutes} min queue` : "Security"}
              </Link>
            </div>
          </motion.div>
        )}
        {flight && !navigable && from && (
          <Card className="flex items-start gap-3 p-4">
            <Timer size={18} className="mt-0.5 shrink-0 text-muted" />
            <p className="text-[13.5px] leading-snug text-muted">
              Indoor routing is available at the demo airport (GWY) only. {from} needs an official indoor map from the airport operator — see the OSM Explorer for what open data exists.
            </p>
          </Card>
        )}

        {/* At your destination */}
        <SectionTitle className="pt-4">{toCity ? `Arriving in ${toCity}` : "Destination"}</SectionTitle>
        <motion.div {...fade(3)} className="space-y-3">
          <WeatherCard section={ins?.destinationWeather} city={toCity ?? to ?? "Destination"} />
          <DestinationCard section={ins?.destination} />
        </motion.div>

        {/* About the flight */}
        <SectionTitle className="pt-4">About this flight</SectionTitle>
        <motion.div {...fade(4)} className="space-y-3">
          <FlightProgressCard flight={flight} from={from ?? "—"} to={to ?? "—"} />
          <FlightFactsCard flight={flight} duration={ins?.duration} schedule={ins?.schedule} distanceKm={ins?.distanceKm} />
          <PunctualityCard section={ins?.history} />
          <AlternativesCard section={ins?.connections} urgent={urgent} />
          {from && <WeatherCard section={ins?.originWeather} city={fromCity ?? from} compact />}
        </motion.div>

        {trip.pass && (
          <>
            <SectionTitle className="pt-4">Your booking</SectionTitle>
            <PassDetailsCard pass={trip.pass} />
          </>
        )}

        {insights.error && <p className="px-1 text-[13px] text-stop">Some trip details couldn&apos;t be loaded: {insights.error}</p>}

        <p className="px-1 pt-2 text-[12px] leading-snug text-faint">
          Each card shows where its data comes from: <b className="font-semibold text-go">Live</b> (SITA, just now), <b className="font-semibold text-muted">Cached</b>,{" "}
          <b className="font-semibold text-accent">Reference</b> (static facts) or <b className="font-semibold text-demo">Simulated</b> (demo). <Link href="/status" className="font-semibold text-accent">Data sources</Link>
        </p>
      </div>
    </AppShell>
  );
}

function Metric({ label, value, sub, warn }: { label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <div className="min-w-0 rounded-2xl bg-black/[0.035] px-3 py-2.5">
      <p className="text-[11.5px] font-medium text-muted">{label}</p>
      <p className={warn ? "mt-0.5 truncate text-[18px] font-semibold tracking-tight text-warn tabular" : "mt-0.5 truncate text-[18px] font-semibold tracking-tight tabular"}>{value}</p>
      {sub && <p className="truncate text-[11px] text-faint">{sub}</p>}
    </div>
  );
}
