"use client";
import clsx from "clsx";
import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Check, LocateOff, MapPinned, QrCode, Search } from "lucide-react";
import type { AirportMap } from "@/lib/types";
import type { PositionMethod } from "@/hooks/usePosition";
import { Modal } from "@/components/ui/Modal";
import { Segmented } from "@/components/ui/primitives";

type Tab = "landmark" | "qr" | "map";

/**
 * Manual positioning. GATEWAY does not pretend to know where you are indoors:
 * the traveller picks a landmark, taps the map, or scans a (simulated) QR marker.
 */
export function StartPicker({
  open,
  onClose,
  map,
  onSet,
  onPickOnMap,
}: {
  open: boolean;
  onClose: () => void;
  map: AirportMap;
  onSet: (nodeId: string, method: PositionMethod, label: string) => void;
  onPickOnMap: () => void;
}) {
  const [tab, setTab] = useState<Tab>("landmark");
  return (
    <Modal open={open} onClose={onClose} title="Where are you?">
      <p className="-mt-1 mb-4 text-[13.5px] leading-snug text-muted">
        Indoor GPS isn&apos;t reliable inside terminals, so GATEWAY never guesses. Choose a nearby landmark, scan a GATEWAY marker, or tap the map.
      </p>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "landmark", label: "Landmark" },
          { value: "qr", label: "Scan marker" },
          { value: "map", label: "On map" },
        ]}
      />
      <div className="mt-4">
        {tab === "landmark" && <Landmarks map={map} onSet={(id, label) => onSet(id, "landmark", label)} />}
        {tab === "qr" && <QrScan map={map} onSet={(id, label) => onSet(id, "qr", label)} />}
        {tab === "map" && (
          <div className="space-y-3 pb-2">
            <div className="flex items-start gap-3 rounded-2xl bg-canvas p-4">
              <MapPinned size={18} className="mt-0.5 shrink-0" />
              <p className="text-[14px] leading-snug text-ink-2">Switch to the right floor, then tap where you are. GATEWAY snaps to the nearest walkway.</p>
            </div>
            <button onClick={onPickOnMap} className="h-11 w-full rounded-full bg-ink text-[15px] font-semibold text-white">
              Tap on map
            </button>
          </div>
        )}
      </div>
      <div className="mt-4 mb-1 flex items-start gap-3 rounded-2xl border border-dashed border-black/10 p-3.5">
        <LocateOff size={16} className="mt-0.5 shrink-0 text-faint" />
        <p className="text-[12.5px] leading-snug text-muted">
          GPS positioning is not used: satellite signals are unreliable indoors and this is a demo airport. Production deployments can add Bluetooth beacons or Wi-Fi RTT positioning.
        </p>
      </div>
    </Modal>
  );
}

function Landmarks({ map, onSet }: { map: AirportMap; onSet: (nodeId: string, label: string) => void }) {
  const [q, setQ] = useState("");
  const items = useMemo(() => {
    const floors = new Map(map.airport.terminals[0].floors.map((f) => [f.level, f.shortName]));
    const named = map.nodes
      .filter((n) => n.name && n.type !== "checkpoint" && !["elevator", "stairs"].includes(n.type))
      .filter((n) => !(n.type === "escalator" && n.floor === 0 && n.zone === "airside"))
      .map((n) => ({ id: n.id, label: n.name!, sub: `${floors.get(n.floor)} · ${n.zone === "airside" ? "After security" : "Before security"}`, type: n.type }));
    const qrs = map.qrMarkers.map((m) => ({ id: m.nodeId, label: m.label, sub: "Landmark", type: "corridor" as const }));
    const seen = new Set<string>();
    return [...qrs, ...named].filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)));
  }, [map]);
  const filtered = items.filter((i) => !q || i.label.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <div className="flex h-10 items-center gap-2 rounded-xl bg-canvas px-3">
        <Search size={15} className="text-faint" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search landmarks or gates" className="flex-1 bg-transparent text-[14px] outline-none" />
      </div>
      <ul className="mt-2 max-h-[42vh] overflow-y-auto">
        {filtered.map((i) => (
          <li key={i.id}>
            <button onClick={() => onSet(i.id, i.label)} className="flex w-full items-center justify-between rounded-xl px-2 py-2.5 text-left hover:bg-canvas">
              <span>
                <span className="block text-[14.5px] font-medium tracking-tight">{i.label}</span>
                <span className="block text-[12px] text-muted">{i.sub}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function QrScan({ map, onSet }: { map: AirportMap; onSet: (nodeId: string, label: string) => void }) {
  const [code, setCode] = useState("");
  const [scanned, setScanned] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const scan = (c: string) => {
    const m = map.qrMarkers.find((x) => x.code.toUpperCase() === c.trim().toUpperCase());
    if (!m) {
      setErr("That code isn't a GATEWAY marker at this airport.");
      return;
    }
    setErr(null);
    setScanned(m.code);
    setTimeout(() => onSet(m.nodeId, `${m.label} (marker ${m.code})`), 650);
  };
  return (
    <div className="space-y-4 pb-1">
      <div className="relative mx-auto aspect-[4/3] w-full overflow-hidden rounded-[22px] bg-[#111214]">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.08),transparent_70%)]" />
        <div className="absolute inset-[18%] rounded-[18px] border-2 border-white/80" />
        {!scanned ? (
          <motion.div
            className="absolute inset-x-[20%] h-0.5 rounded-full bg-accent shadow-[0_0_16px_2px_rgba(10,108,255,0.7)]"
            initial={{ top: "22%" }}
            animate={{ top: ["22%", "78%", "22%"] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
          />
        ) : (
          <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="absolute inset-0 grid place-items-center">
            <span className="grid size-14 place-items-center rounded-full bg-go text-white">
              <Check size={28} strokeWidth={3} />
            </span>
          </motion.div>
        )}
        <p className="absolute inset-x-0 bottom-3 text-center text-[12px] font-medium text-white/70">Simulated camera · prototype</p>
      </div>
      <p className="text-[13px] leading-snug text-muted">
        GATEWAY markers are placed at landmarks. This prototype simulates scanning — pick a marker below or type its code.
      </p>
      <div className="flex gap-2">
        <div className="flex h-10 flex-1 items-center gap-2 rounded-xl bg-canvas px-3">
          <QrCode size={15} className="text-faint" />
          <input value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && scan(code)} placeholder="GWY-QR-101" className="flex-1 bg-transparent text-[14px] uppercase outline-none placeholder:normal-case" />
        </div>
        <button onClick={() => scan(code)} className="h-10 rounded-full bg-ink px-4 text-[14px] font-semibold text-white">
          Scan
        </button>
      </div>
      {err && <p className="text-[13px] text-stop">{err}</p>}
      <div className="flex flex-wrap gap-1.5">
        {map.qrMarkers.map((m) => (
          <button
            key={m.code}
            onClick={() => scan(m.code)}
            className={clsx("rounded-full px-3 py-1.5 text-[12.5px] font-medium transition", scanned === m.code ? "bg-go text-white" : "bg-canvas hover:bg-fill")}
          >
            {m.label}
          </button>
        ))}
      </div>
    </div>
  );
}
