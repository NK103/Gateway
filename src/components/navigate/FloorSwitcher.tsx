"use client";
import clsx from "clsx";
import type { Floor } from "@/lib/types";

export function FloorSwitcher({
  floors,
  value,
  onChange,
  routeFloors,
}: {
  floors: Floor[];
  value: number;
  onChange: (f: number) => void;
  routeFloors?: Set<number>;
}) {
  const sorted = [...floors].sort((a, b) => b.level - a.level);
  return (
    <div className="flex flex-col overflow-hidden rounded-2xl bg-white/90 p-1 shadow-pill ring-1 ring-black/5 backdrop-blur-xl" role="radiogroup" aria-label="Floor">
      {sorted.map((f) => (
        <button
          key={f.level}
          role="radio"
          aria-checked={value === f.level}
          title={`${f.name} — ${f.description}`}
          onClick={() => onChange(f.level)}
          className={clsx(
            "relative grid size-10 place-items-center rounded-xl text-[13px] font-semibold tracking-tight transition",
            value === f.level ? "bg-ink text-white" : "text-ink hover:bg-fill",
          )}
        >
          {f.shortName}
          {routeFloors?.has(f.level) && value !== f.level && <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-accent" />}
        </button>
      ))}
    </div>
  );
}
