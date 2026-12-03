"use client";
import clsx from "clsx";
import type { DataSource, Provenance } from "@/lib/types";
import { relativeAgo } from "@/lib/format";
import { useNow } from "@/hooks/useNow";

const LABEL: Record<DataSource, string> = { live: "Live", cached: "Cached", demo: "Simulated", reference: "Reference" };

/**
 * Data provenance pill. Live = green, cached = grey, demo = violet.
 * Demo data is always called "Simulated" — never "live".
 */
export function SourceBadge({ meta, className, showTime = true }: { meta?: Provenance; className?: string; showTime?: boolean }) {
  const now = useNow(30_000);
  if (!meta) return null;
  const s = meta.source;
  return (
    <span
      title={`${meta.provider}${meta.note ? ` — ${meta.note}` : ""}`}
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium tracking-tight",
        s === "live" && "bg-go-soft text-go",
        s === "cached" && "bg-fill text-muted",
        s === "demo" && "bg-demo-soft text-demo",
        s === "reference" && "bg-accent/10 text-accent",
        className,
      )}
    >
      <span className={clsx("size-1.5 rounded-full", s === "live" ? "bg-go" : s === "cached" ? "bg-faint" : s === "reference" ? "bg-accent" : "bg-demo")} />
      {LABEL[s]}
      {meta.stale && " · stale"}
      {showTime && (s === "live" || s === "cached") && <span className="opacity-70">· {relativeAgo(meta.fetchedAt, now)}</span>}
    </span>
  );
}
