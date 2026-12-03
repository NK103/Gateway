"use client";
import { motion, useAnimationControls, type PanInfo } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";

export type SheetSnap = "peek" | "half" | "full";

/** Apple-Maps-style draggable bottom sheet (mobile). */
export function BottomSheet({
  children,
  snap,
  onSnapChange,
  peekHeight = 196,
}: {
  children: ReactNode;
  snap: SheetSnap;
  onSnapChange: (s: SheetSnap) => void;
  peekHeight?: number;
}) {
  const controls = useAnimationControls();
  const [vh, setVh] = useState(800);
  useEffect(() => {
    const f = () => setVh(window.innerHeight);
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  const heights: Record<SheetSnap, number> = { peek: peekHeight, half: Math.round(vh * 0.52), full: Math.round(vh * 0.9) };
  const fullH = heights.full;
  const yFor = (s: SheetSnap) => fullH - heights[s];

  useEffect(() => {
    controls.start({ y: yFor(snap), transition: { type: "spring", stiffness: 380, damping: 38 } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap, vh]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const cur = yFor(snap) + info.offset.y;
    const projected = cur + info.velocity.y * 0.18;
    const order: SheetSnap[] = ["full", "half", "peek"];
    const best = order.reduce((a, b) => (Math.abs(yFor(a) - projected) < Math.abs(yFor(b) - projected) ? a : b));
    if (best === snap) controls.start({ y: yFor(snap), transition: { type: "spring", stiffness: 380, damping: 38 } });
    onSnapChange(best);
  };

  return (
    <motion.div
      className="fixed inset-x-0 bottom-0 z-30 flex flex-col rounded-t-[28px] bg-white/95 shadow-[0_-12px_40px_-16px_rgba(0,0,0,0.25)] ring-1 ring-black/5 backdrop-blur-2xl"
      style={{ height: fullH }}
      initial={{ y: yFor(snap) }}
      animate={controls}
      drag="y"
      dragConstraints={{ top: 0, bottom: fullH - heights.peek }}
      dragElastic={0.08}
      dragMomentum={false}
      onDragEnd={onDragEnd}
    >
      <button
        className="flex w-full shrink-0 justify-center pt-2.5 pb-1.5"
        onClick={() => onSnapChange(snap === "peek" ? "half" : snap === "half" ? "full" : "half")}
        aria-label="Resize panel"
      >
        <span className="h-1.5 w-10 rounded-full bg-black/15" />
      </button>
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(env(safe-area-inset-bottom),20px)]"
        style={{ maxHeight: heights[snap] - 22 }}
        onPointerDownCapture={(e) => {
          // Let the content scroll without dragging the sheet when expanded.
          if (snap === "full") e.stopPropagation();
        }}
      >
        {children}
      </div>
    </motion.div>
  );
}
