"use client";
import clsx from "clsx";
import { Footprints, ShieldCheck, Timer, Plane } from "lucide-react";
import type { Readiness, ReadinessLevel } from "@/lib/navigation/readiness";
import { formatClock, formatMinutes } from "@/lib/format";

const TONE: Record<ReadinessLevel, { dot: string; text: string; soft: string; bar: string }> = {
  relaxed: { dot: "bg-go", text: "text-go", soft: "bg-go-soft", bar: "bg-go" },
  "on-time": { dot: "bg-go", text: "text-go", soft: "bg-go-soft", bar: "bg-go" },
  "leave-now": { dot: "bg-warn", text: "text-warn", soft: "bg-warn-soft", bar: "bg-warn" },
  tight: { dot: "bg-warn", text: "text-warn", soft: "bg-warn-soft", bar: "bg-warn" },
  "at-risk": { dot: "bg-stop", text: "text-stop", soft: "bg-stop-soft", bar: "bg-stop" },
  closed: { dot: "bg-faint", text: "text-muted", soft: "bg-fill", bar: "bg-faint" },
};

export function ReadinessLine({ readiness }: { readiness: Readiness }) {
  const t = TONE[readiness.level];
  return (
    <p className="flex items-center gap-2 text-[13.5px] font-medium tracking-tight">
      <span className={clsx("size-2 shrink-0 rounded-full", t.dot)} />
      <span className="truncate">{readiness.headline}</span>
    </p>
  );
}

/** Full readiness panel: headline, gentle timeline, and the numbers behind it. */
export function ReadinessCard({ readiness, fromLabel, className, compact }: { readiness: Readiness; fromLabel?: string; className?: string; compact?: boolean }) {
  const t = TONE[readiness.level];
  const total = Math.max(readiness.minutesToBoarding, readiness.travelMinutes, 1);
  const travelPct = Math.min(100, (readiness.travelMinutes / total) * 100);
  return (
    <div className={clsx("rounded-[22px] bg-white p-5 shadow-card ring-1 ring-black/[0.04]", className)}>
      <div className="flex items-start gap-3">
        <span className={clsx("mt-1.5 size-2.5 shrink-0 rounded-full", t.dot)} />
        <div className="min-w-0">
          <p className="text-[19px] font-semibold leading-tight tracking-tight">{readiness.headline}</p>
          <p className="mt-1 text-[14px] leading-snug text-muted">{readiness.message}</p>
        </div>
      </div>

      {readiness.level !== "closed" && (
        <>
          <div className="mt-5">
            <div className="relative h-1.5 overflow-hidden rounded-full bg-fill">
              <div className={clsx("absolute inset-y-0 right-0 rounded-full opacity-80", t.bar)} style={{ width: `${travelPct}%` }} />
            </div>
            <div className="mt-2 flex justify-between text-[11.5px] text-faint tabular">
              <span>Now</span>
              <span>
                Boarding {formatClock(readiness.boardingAt.toISOString())}
                {readiness.boardingIsEstimate && " (est.)"}
              </span>
            </div>
          </div>
          <div className={clsx("mt-4 grid grid-cols-2 gap-2", !compact && "sm:grid-cols-4")}>
            <Metric icon={<Footprints size={14} />} label="Walk" value={formatMinutes(readiness.walkMinutes)} />
            <Metric icon={<ShieldCheck size={14} />} label="Security" value={readiness.queueMinutes == null ? "—" : formatMinutes(readiness.queueMinutes)} />
            <Metric icon={<Timer size={14} />} label="To boarding" value={readiness.minutesToBoarding > 0 ? formatMinutes(readiness.minutesToBoarding) : "Now"} />
            <Metric icon={<Plane size={14} />} label="To departure" value={readiness.minutesToDeparture > 0 ? formatMinutes(readiness.minutesToDeparture) : "—"} />
          </div>
          <p className="mt-3.5 text-[12px] leading-snug text-faint">
            {fromLabel ? `From ${fromLabel}. ` : ""}Leave by {formatClock(readiness.leaveBy.toISOString())} to keep a 10-minute buffer.
            {readiness.boardingIsEstimate && " Boarding time not published — estimated as 30 min before departure."}
          </p>
        </>
      )}
    </div>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-black/[0.035] px-3 py-2.5">
      <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted">
        {icon}
        {label}
      </p>
      <p className="mt-0.5 text-[16px] font-semibold tracking-tight tabular">{value}</p>
    </div>
  );
}
