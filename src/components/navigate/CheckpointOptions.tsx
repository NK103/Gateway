"use client";
import clsx from "clsx";
import type { CheckpointOption } from "@/lib/navigation/planner";
import type { Provenance } from "@/lib/types";
import { SourceBadge } from "@/components/ui/SourceBadge";
import { CONGESTION } from "@/components/security/WaitTimeList";

export function CheckpointOptions({
  options,
  recommendedId,
  selectedId,
  forced,
  onSelect,
  meta,
}: {
  options: CheckpointOption[];
  recommendedId?: string;
  selectedId?: string;
  forced: boolean;
  onSelect: (id: string | null) => void;
  meta?: Provenance;
}) {
  const best = options.find((o) => o.checkpoint.id === recommendedId);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between px-1">
        <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-muted">Security</p>
        <SourceBadge meta={meta} />
      </div>
      <div className="space-y-1.5">
        {options.map((o) => {
          const c = CONGESTION[o.wait?.congestion ?? "unknown"];
          const sel = o.checkpoint.id === selectedId;
          const rec = o.checkpoint.id === recommendedId;
          const delta = best && o.totalSeconds != null && best.totalSeconds != null ? Math.round((o.totalSeconds - best.totalSeconds) / 60) : null;
          return (
            <button
              key={o.checkpoint.id}
              disabled={!o.available}
              onClick={() => onSelect(rec ? null : o.checkpoint.id)}
              className={clsx(
                "flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left ring-1 transition",
                sel ? "bg-white ring-accent/40 shadow-sm" : "bg-canvas ring-transparent hover:bg-fill",
                !o.available && "opacity-55",
              )}
            >
              <span className={clsx("size-2.5 shrink-0 rounded-full", sel ? "bg-accent" : "bg-black/15")} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="text-[14.5px] font-semibold tracking-tight">{o.checkpoint.name}</span>
                  {rec && <span className="rounded-full bg-go-soft px-1.5 py-0.5 text-[10.5px] font-semibold text-go">Recommended</span>}
                </span>
                <span className="mt-0.5 block text-[12.5px] text-muted">
                  {!o.available
                    ? o.reason
                    : `${Math.round((o.walkSeconds ?? 0) / 60)} min walk + ${o.waitMinutes == null ? "unknown" : `${o.waitMinutes} min`} queue`}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-[17px] font-semibold tracking-tight tabular">
                  {o.totalSeconds != null ? `${Math.round(o.totalSeconds / 60)} min` : "—"}
                </span>
                <span className={clsx("block text-[11.5px] font-medium", rec ? "text-go" : delta && delta > 0 ? "text-muted" : c.text)}>
                  {!o.available ? "" : rec ? "Fastest total" : delta != null ? `+${delta} min` : c.label}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {forced && (
        <button onClick={() => onSelect(null)} className="mt-2 px-1 text-[13px] font-semibold text-accent">
          Use recommended checkpoint
        </button>
      )}
    </div>
  );
}
