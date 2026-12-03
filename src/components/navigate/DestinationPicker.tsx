"use client";
import clsx from "clsx";
import type { AirportMap, PoiCategory } from "@/lib/types";
import { Modal } from "@/components/ui/Modal";
import { PoiIcon, POI_COLOR, POI_LABEL } from "@/components/map/poi-style";

const CATS: PoiCategory[] = ["toilets", "cafe", "restaurant", "shop", "duty_free", "pharmacy", "lounge", "water", "information", "prayer", "family", "charging"];

export function DestinationPicker({
  open,
  onClose,
  map,
  activeGate,
  onGate,
  onCategory,
}: {
  open: boolean;
  onClose: () => void;
  map: AirportMap;
  activeGate?: string | null;
  onGate: (code: string) => void;
  onCategory: (c: PoiCategory) => void;
}) {
  const piers = ["A", "B", "C"];
  return (
    <Modal open={open} onClose={onClose} title="Where to?">
      {piers.map((p) => (
        <div key={p} className="mb-4">
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
            Pier {p} {p === "C" && <span className="normal-case tracking-normal text-faint">· Level 0 · bus gates</span>}
          </p>
          <div className="grid grid-cols-6 gap-1.5">
            {map.gates
              .filter((g) => g.pier === p)
              .sort((a, b) => Number(a.code.slice(1)) - Number(b.code.slice(1)))
              .map((g) => (
                <button
                  key={g.code}
                  onClick={() => onGate(g.code)}
                  className={clsx(
                    "h-10 rounded-xl text-[14px] font-semibold tracking-tight transition",
                    activeGate === g.code ? "bg-ink text-white" : "bg-canvas hover:bg-fill",
                  )}
                >
                  {g.code}
                </button>
              ))}
          </div>
        </div>
      ))}
      <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">Nearest…</p>
      <div className="grid grid-cols-3 gap-1.5 pb-2">
        {CATS.map((c) => (
          <button key={c} onClick={() => onCategory(c)} className="flex items-center gap-2 rounded-xl bg-canvas px-2.5 py-2.5 text-left text-[13px] font-medium hover:bg-fill">
            <span className="grid size-6 shrink-0 place-items-center rounded-full text-white" style={{ background: POI_COLOR[c] }}>
              <PoiIcon category={c} size={12} />
            </span>
            <span className="truncate">{POI_LABEL[c]}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
