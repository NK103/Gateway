import clsx from "clsx";
import type { Flight, FlightStatusCategory } from "@/lib/types";

const TONE: Record<FlightStatusCategory, "go" | "warn" | "stop" | "neutral" | "accent"> = {
  scheduled: "neutral",
  "on-time": "go",
  delayed: "warn",
  boarding: "accent",
  "final-call": "warn",
  "gate-closed": "stop",
  departed: "neutral",
  cancelled: "stop",
  diverted: "warn",
  unknown: "neutral",
};

export function StatusPill({ flight, className }: { flight: Flight; className?: string }) {
  const tone = TONE[flight.status.category];
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold tracking-tight",
        tone === "go" && "bg-go-soft text-go",
        tone === "warn" && "bg-warn-soft text-warn",
        tone === "stop" && "bg-stop-soft text-stop",
        tone === "accent" && "bg-accent-soft text-accent",
        tone === "neutral" && "bg-fill text-muted",
        className,
      )}
    >
      <span className={clsx("size-1.5 rounded-full", tone === "go" ? "bg-go" : tone === "warn" ? "bg-warn" : tone === "stop" ? "bg-stop" : tone === "accent" ? "bg-accent" : "bg-faint")} />
      {flight.status.text}
    </span>
  );
}
