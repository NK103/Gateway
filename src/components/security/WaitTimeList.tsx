"use client";
import clsx from "clsx";
import { ShieldCheck } from "lucide-react";
import type { CheckpointWait, Congestion } from "@/lib/types";
import { formatClock } from "@/lib/format";

export const CONGESTION: Record<Congestion, { label: string; text: string; soft: string; bar: string }> = {
  low: { label: "Low", text: "text-go", soft: "bg-go-soft", bar: "bg-go" },
  moderate: { label: "Moderate", text: "text-warn", soft: "bg-warn-soft", bar: "bg-warn" },
  high: { label: "High", text: "text-stop", soft: "bg-stop-soft", bar: "bg-stop" },
  closed: { label: "Closed", text: "text-muted", soft: "bg-fill", bar: "bg-faint" },
  unknown: { label: "No data", text: "text-muted", soft: "bg-fill", bar: "bg-faint" },
};

export function congestionColor(c: Congestion): string {
  return c === "low" ? "#18975a" : c === "moderate" ? "#d38a12" : c === "high" ? "#d12f24" : "#a1a1a6";
}

/** Compact list of checkpoint queues. */
export function WaitTimeRow({
  wait,
  description,
  badge,
  extra,
  selected,
  onClick,
}: {
  wait: CheckpointWait;
  description?: string;
  badge?: React.ReactNode;
  extra?: React.ReactNode;
  selected?: boolean;
  onClick?: () => void;
}) {
  const c = CONGESTION[wait.congestion];
  const pct = wait.waitMinutes == null ? 0 : Math.min(100, (wait.waitMinutes / 40) * 100);
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      onClick={onClick}
      className={clsx(
        "flex w-full items-center gap-3.5 rounded-2xl px-3.5 py-3 text-left transition",
        onClick && "hover:bg-canvas",
        selected && "bg-accent-soft/60 ring-1 ring-accent/25",
      )}
    >
      <span className={clsx("grid size-10 shrink-0 place-items-center rounded-xl", c.soft, c.text)}>
        <ShieldCheck size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-[15px] font-semibold tracking-tight">{wait.name}</span>
          {badge}
        </span>
        <span className="mt-0.5 block truncate text-[12.5px] text-muted">
          {description ? `${description} · ` : ""}
          {wait.open ? `Updated ${formatClock(wait.lastUpdated)}` : "Currently closed"}
        </span>
        {wait.open && (
          <span className="mt-2 block h-1 w-full max-w-40 overflow-hidden rounded-full bg-fill">
            <span className={clsx("block h-full rounded-full", c.bar)} style={{ width: `${Math.max(6, pct)}%` }} />
          </span>
        )}
      </span>
      <span className="shrink-0 text-right">
        <span className={clsx("block text-[22px] leading-none font-semibold tracking-tight tabular", !wait.open && "text-faint")}>
          {wait.open ? (wait.waitMinutes ?? "—") : "—"}
          {wait.open && wait.waitMinutes != null && <span className="ml-0.5 text-[13px] font-medium text-muted">min</span>}
        </span>
        <span className={clsx("mt-1 block text-[11.5px] font-medium", c.text)}>{c.label}</span>
        {extra}
      </span>
    </Comp>
  );
}
