"use client";
import { motion } from "motion/react";
import { ArrowRight, BellRing } from "lucide-react";
import type { GateChange } from "@/hooks/useFlight";
import { formatClock } from "@/lib/format";

export function GateChangeBanner({ change }: { change: GateChange }) {
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      className="overflow-hidden"
    >
      <div className="flex items-center gap-3 rounded-2xl bg-warn-soft px-3.5 py-3 text-warn">
        <BellRing size={17} className="shrink-0" />
        <div className="min-w-0 flex-1 text-[13.5px] leading-snug">
          <span className="font-semibold">Gate changed</span>
          <span className="ml-1.5 inline-flex items-center gap-1 font-semibold text-ink">
            {change.from ?? "—"} <ArrowRight size={13} className="text-warn" /> {change.to}
          </span>
          <span className="ml-1.5 text-warn/80">· {formatClock(change.at)}</span>
        </div>
      </div>
    </motion.div>
  );
}
