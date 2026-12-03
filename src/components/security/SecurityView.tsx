"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { Clock3, Navigation, Route as RouteIcon } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { Card, SectionTitle, Skeleton } from "@/components/ui/primitives";
import { SourceBadge } from "@/components/ui/SourceBadge";
import { WaitTimeRow } from "./WaitTimeList";
import { gateNodeId, useAirportMap, useJourney, useWaitTimes } from "@/hooks/useAirport";
import { usePosition } from "@/hooks/usePosition";
import { useTrip } from "@/hooks/useTrip";
import { useFlight } from "@/hooks/useFlight";
import { DEFAULT_ROUTE_OPTIONS } from "@/lib/navigation/graph";
import { formatClock } from "@/lib/format";

export function SecurityView() {
  const { data, meta, loading, error } = useWaitTimes();
  const map = useAirportMap().data;
  const { position } = usePosition();
  const { trip } = useTrip();
  const { flight } = useFlight(trip?.flightNumber);
  const gate = flight?.origin.iata === "GWY" ? flight.gate : null;
  const start = position?.nodeId ?? map?.defaultStartNodeId;
  const startNode = map?.nodes.find((n) => n.id === start);
  // Without a flight, plan to the airside marketplace.
  const target = gateNodeId(map, gate) ?? (map ? "MK" : null);
  const plan = useJourney(map, data, start, target, DEFAULT_ROUTE_OPTIONS);
  const rec = plan?.recommended;

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl pt-8">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-[34px] leading-tight font-semibold tracking-[-0.03em]">Security</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[14px] text-muted">
            Gateway International · Terminal 1 · Level 1
            <SourceBadge meta={meta} />
          </div>
        </motion.div>

        {plan?.requiresSecurity && rec && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
            <Card className="mt-7 p-5">
              <div className="flex items-start gap-3.5">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-go-soft text-go">
                  <RouteIcon size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-go">Recommended</p>
                  <p className="mt-0.5 text-[20px] leading-tight font-semibold tracking-tight">Use {rec.checkpoint.name}</p>
                  <p className="mt-1 text-[14px] leading-snug text-muted">
                    About {Math.round((rec.totalSeconds ?? 0) / 60)} min to {gate ? `Gate ${gate}` : "the departures marketplace"} from {position?.label ?? startNode?.name ?? "the entrance"}: {Math.round((rec.walkSeconds ?? 0) / 60)} min walking + {rec.waitMinutes ?? "?"} min queue.
                  </p>
                  {plan.options.filter((o) => o.available && o !== rec).map((o) => (
                    <p key={o.checkpoint.id} className="mt-1 text-[13px] text-faint">
                      {o.checkpoint.name}: {Math.round((o.totalSeconds ?? 0) / 60)} min total (+{Math.round(((o.totalSeconds ?? 0) - (rec.totalSeconds ?? 0)) / 60)} min)
                    </p>
                  ))}
                </div>
              </div>
              <Link
                href={gate ? `/navigate?flight=${flight?.flightNumber}` : "/navigate"}
                className="mt-4 flex h-11 items-center justify-center gap-2 rounded-full bg-ink text-[15px] font-semibold text-white"
              >
                <Navigation size={15} className="fill-white" /> Navigate via {rec.checkpoint.name}
              </Link>
            </Card>
          </motion.div>
        )}

        <SectionTitle className="mt-9 mb-3">Checkpoints</SectionTitle>
        <Card className="p-2">
          {loading && !data && (
            <div className="space-y-2 p-2">
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
          )}
          {error && <p className="p-4 text-[14px] text-stop">{error}</p>}
          {data?.checkpoints.map((w) => {
            const cp = map?.checkpoints.find((c) => c.id === w.checkpointId);
            return (
              <WaitTimeRow
                key={w.checkpointId}
                wait={w}
                description={cp?.description}
                badge={rec?.checkpoint.id === w.checkpointId ? <span className="rounded-full bg-go-soft px-1.5 py-0.5 text-[10.5px] font-semibold text-go">Best total</span> : undefined}
                extra={w.rangeMinutes && w.open ? <span className="block text-[11px] text-faint tabular">{w.rangeMinutes[0]}–{w.rangeMinutes[1]} min</span> : undefined}
              />
            );
          })}
        </Card>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Card className="p-5">
            <p className="flex items-center gap-2 text-[14px] font-semibold">
              <Clock3 size={16} /> How we recommend
            </p>
            <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
              The shortest queue isn&apos;t always fastest. GATEWAY adds the walk from your position to each checkpoint, the queue, and the walk on to your gate — then picks the lowest total.
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-[14px] font-semibold">About this data</p>
            <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
              {meta?.source === "demo"
                ? "These queue times are simulated from a typical daily demand curve. No live wait-time source is connected, so they are not real measurements."
                : `Provided by ${meta?.provider}. Last updated ${formatClock(meta?.fetchedAt)}.`}
            </p>
            <div className="mt-3 flex gap-3 text-[12px] text-muted">
              <Legend color="bg-go" label="< 10 min" />
              <Legend color="bg-warn" label="10–20" />
              <Legend color="bg-stop" label="> 20" />
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-2 rounded-full ${color}`} />
      {label}
    </span>
  );
}
