"use client";
import clsx from "clsx";
import {
  ArrowUp,
  ArrowUpDown,
  ChevronsUp,
  CornerUpLeft,
  CornerUpRight,
  Footprints,
  MapPin,
  MoveRight,
  ShieldCheck,
  CircleDot,
} from "lucide-react";
import type { Step, StepIcon } from "@/lib/navigation/instructions";

const ICONS: Record<StepIcon, React.ComponentType<{ size?: number; strokeWidth?: number }>> = {
  start: CircleDot,
  straight: ArrowUp,
  left: CornerUpLeft,
  right: CornerUpRight,
  security: ShieldCheck,
  elevator: ArrowUpDown,
  escalator: ChevronsUp,
  stairs: Footprints,
  travelator: MoveRight,
  arrive: MapPin,
};

export function StepList({ steps, activeIndex, onSelect }: { steps: Step[]; activeIndex?: number; onSelect?: (s: Step, i: number) => void }) {
  return (
    <ol className="relative">
      {steps.map((s, i) => {
        const Icon = ICONS[s.icon];
        const last = i === steps.length - 1;
        const active = activeIndex === i;
        return (
          <li key={i} className="relative">
            {!last && <span className="absolute top-10 bottom-0 left-[23px] w-px bg-black/[0.08]" />}
            <button
              onClick={() => onSelect?.(s, i)}
              className={clsx("flex w-full items-start gap-3 rounded-2xl px-2 py-2 text-left transition hover:bg-canvas", active && "bg-accent-soft/70")}
            >
              <span
                className={clsx(
                  "relative z-10 grid size-8 shrink-0 place-items-center rounded-full",
                  s.icon === "arrive" ? "bg-ink text-white" : s.icon === "security" ? "bg-go-soft text-go" : s.icon === "start" ? "bg-accent text-white" : "bg-canvas text-ink",
                )}
              >
                <Icon size={15} strokeWidth={2.3} />
              </span>
              <span className="min-w-0 flex-1 pt-1">
                <span className="block text-[14.5px] leading-snug font-medium tracking-tight">{s.text}</span>
                {s.detail && <span className="mt-0.5 block text-[12.5px] text-muted">{s.detail}</span>}
              </span>
              <span className="shrink-0 pt-1.5 text-[11px] font-semibold text-faint">L{s.floor}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
