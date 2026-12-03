"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Camera, ChevronRight, ClipboardPaste, Download, ImageUp, Loader2, Lock, Plane, Sparkles, Trash2 } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { Button, Card, SectionTitle } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { BoardingPassCard } from "./BoardingPassCard";
import { CameraScanner } from "./CameraScanner";
import { useTrip, type StoredPass } from "@/hooks/useTrip";
import { useFlight } from "@/hooks/useFlight";
import { BcbpError, buildBcbp, parseBcbp, type BoardingPass } from "@/lib/bcbp";
import { decodeImageFile, drawPdf417 } from "@/lib/barcode";
import type { Flight } from "@/lib/types";

const FN = /^([A-Z0-9]{2})\s?(\d{1,4}[A-Z]?)$/;
const today = () => new Date().toLocaleDateString("en-CA"); // yyyy-mm-dd, local

export function PassView() {
  const router = useRouter();
  const { push } = useToast();
  const { trip, addTrip, removeTrip } = useTrip();
  const [scanOpen, setScanOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const acceptPass = useCallback(
    (text: string, source: StoredPass["source"]) => {
      let bp: BoardingPass;
      try {
        bp = parseBcbp(text.trim());
      } catch (e) {
        setError(e instanceof BcbpError ? e.message : "That barcode couldn't be read as a boarding pass.");
        return;
      }
      // Multi-leg passes: use the first leg that isn't in the past.
      const t = today();
      const leg = bp.legs.find((l) => !l.date || l.date >= t) ?? bp.legs[bp.legs.length - 1];
      addTrip(`${leg.carrier}${leg.flightNumber}`, {
        date: leg.date,
        from: leg.from,
        to: leg.to,
        pass: {
          raw: text.trim(),
          passengerName: bp.displayName,
          pnr: leg.pnr,
          seat: leg.seat,
          cabin: leg.cabin,
          compartment: leg.compartment,
          sequence: leg.sequence,
          frequentFlyer: leg.frequentFlyerNumber ? `${leg.frequentFlyerAirline ?? ""} ${leg.frequentFlyerNumber}`.trim() : null,
          freeBaggage: leg.freeBaggage ?? null,
          fastTrack: leg.fastTrack,
          source,
        },
      });
      setError(null);
      push({ tone: "success", title: "Boarding pass added", body: `${leg.carrier} ${leg.flightNumber} · ${leg.from} → ${leg.to}${leg.seat ? ` · Seat ${leg.seat}` : ""}` });
      router.push("/trip");
    },
    [addTrip, push, router],
  );

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy("Reading barcode…");
    setError(null);
    try {
      acceptPass(await decodeImageFile(f), "upload");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <AppShell>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="pt-3">
        <h1 className="text-[34px] leading-tight font-semibold tracking-[-0.03em]">Boarding pass</h1>
        <p className="mt-1 text-[15px] leading-snug text-muted">Scan or upload your pass, or enter a flight number — GATEWAY shows everything about your trip.</p>
      </motion.div>

      {trip && <CurrentTrip onRemove={removeTrip} />}

      <SectionTitle className="mt-8">{trip ? "Replace" : "Add your flight"}</SectionTitle>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <BigAction icon={<Camera size={22} />} title="Scan pass" sub="Use the camera" onClick={() => setScanOpen(true)} primary />
        <BigAction icon={<ImageUp size={22} />} title="Upload" sub="Photo or screenshot" onClick={() => fileRef.current?.click()} />
      </div>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />

      {busy && (
        <p className="mt-3 flex items-center gap-2 px-1 text-[14px] text-muted">
          <Loader2 size={16} className="animate-spin" /> {busy}
        </p>
      )}
      {error && <p className="mt-3 rounded-2xl bg-stop-soft px-4 py-3 text-[14px] leading-snug text-stop">{error}</p>}

      <FlightNumberForm
        onFound={(f, date) => {
          addTrip(f.flightNumber, { date, from: f.origin.iata, to: f.destination.iata, pass: null });
          push({ tone: "success", title: "Flight added", body: `${f.displayNumber} to ${f.destination.city ?? f.destination.name}` });
          router.push("/trip");
        }}
      />

      <PasteBarcode onSubmit={(t) => acceptPass(t, "paste")} />

      <SampleCard onUse={(raw) => acceptPass(raw, "sample")} />

      <div className="mt-8 flex items-start gap-3 px-1 text-[12.5px] leading-snug text-faint">
        <Lock size={14} className="mt-0.5 shrink-0" />
        <p>
          Barcodes are decoded on your device and saved only in this browser. Your name and booking reference are never sent to a server — only the flight number, date and airports are used to look up
          live information.
        </p>
      </div>

      <CameraScanner
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        onResult={(t) => {
          setScanOpen(false);
          acceptPass(t, "camera");
        }}
      />
    </AppShell>
  );
}

function CurrentTrip({ onRemove }: { onRemove: () => void }) {
  const { trip } = useTrip();
  const { flight } = useFlight(trip?.flightNumber, trip?.date);
  if (!trip) return null;
  return (
    <div className="mt-6">
      <Link href="/trip" className="block transition active:scale-[0.99]">
        <BoardingPassCard trip={trip} flight={flight} />
      </Link>
      <div className="mt-3 flex gap-2">
        <Link href="/trip" className="flex h-11 flex-1 items-center justify-center gap-1 rounded-full bg-ink text-[15px] font-semibold text-white">
          Everything about this trip <ChevronRight size={17} />
        </Link>
        <button onClick={onRemove} className="grid size-11 place-items-center rounded-full bg-fill text-muted" aria-label="Remove boarding pass">
          <Trash2 size={17} />
        </button>
      </div>
    </div>
  );
}

function BigAction({ icon, title, sub, onClick, primary }: { icon: React.ReactNode; title: string; sub: string; onClick: () => void; primary?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={
        primary
          ? "flex flex-col items-start rounded-[22px] bg-accent p-4 text-left text-white shadow-card transition active:scale-[0.98]"
          : "flex flex-col items-start rounded-[22px] bg-white p-4 text-left shadow-card ring-1 ring-black/[0.04] transition active:scale-[0.98]"
      }
    >
      <span className={primary ? "grid size-10 place-items-center rounded-2xl bg-white/20" : "grid size-10 place-items-center rounded-2xl bg-canvas"}>{icon}</span>
      <span className="mt-6 text-[16px] font-semibold tracking-tight">{title}</span>
      <span className={primary ? "text-[13px] text-white/75" : "text-[13px] text-muted"}>{sub}</span>
    </button>
  );
}

function FlightNumberForm({ onFound }: { onFound: (f: Flight, date: string) => void }) {
  const [fn, setFn] = useState("");
  const [date, setDate] = useState("");
  const [state, setState] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });
  useEffect(() => setDate(today()), []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = fn.toUpperCase().replace(/[\s-]/g, "");
    const m = q.match(FN);
    if (!m) return setState({ loading: false, error: "Enter a flight number like LH1234 or BA 917." });
    setState({ loading: true, error: null });
    try {
      const res = await fetch(`/api/flights/${m[1]}${m[2]}${date ? `?date=${date}` : ""}`);
      const json = await res.json();
      if (!res.ok && res.status !== 404) return setState({ loading: false, error: json?.error?.message ?? "Flight lookup failed." });
      if (!json.data) {
        const demo = (json.meta ?? json.error?.meta)?.source === "demo";
        return setState({
          loading: false,
          error: demo
            ? `No ${m[1]} ${m[2]} in the demo. Without SITA credentials only the simulated Gateway International flights exist — try LH1234, BA917 or KL1772.`
            : `We couldn't find ${m[1]} ${m[2]} on ${date}. Check the number and date.`,
        });
      }
      setState({ loading: false, error: null });
      onFound(json.data as Flight, date);
    } catch {
      setState({ loading: false, error: "You appear to be offline." });
    }
  };
  return (
    <Card className="mt-3 p-4">
      <form onSubmit={submit}>
        <p className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
          <Plane size={16} className="text-muted" /> Enter a flight number
        </p>
        <div className="mt-3 flex gap-2">
          <input
            value={fn}
            onChange={(e) => setFn(e.target.value)}
            placeholder="LH 1234"
            autoCapitalize="characters"
            autoComplete="off"
            className="h-11 min-w-0 flex-1 rounded-xl bg-canvas px-3.5 text-[16px] font-semibold tracking-tight uppercase outline-none placeholder:font-normal placeholder:normal-case placeholder:text-faint focus:ring-2 focus:ring-accent/30"
            aria-label="Flight number"
          />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-11 w-[138px] rounded-xl bg-canvas px-2.5 text-[14px] font-medium outline-none focus:ring-2 focus:ring-accent/30"
            aria-label="Date"
          />
        </div>
        {state.error && <p className="mt-2.5 text-[13px] leading-snug text-stop">{state.error}</p>}
        <Button className="mt-3 w-full" disabled={state.loading || !fn.trim()}>
          {state.loading ? <Loader2 size={16} className="animate-spin" /> : null}
          Show my flight
        </Button>
      </form>
    </Card>
  );
}

function PasteBarcode({ onSubmit }: { onSubmit: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  return (
    <div className="mt-3">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 rounded-2xl px-2 py-2 text-[14px] font-medium text-muted">
        <ClipboardPaste size={16} /> Paste barcode text instead
        <ChevronRight size={16} className={open ? "ml-auto rotate-90 transition" : "ml-auto transition"} />
      </button>
      {open && (
        <Card className="mt-1 p-4">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            placeholder="M1DOE/JANE            EABC123 ZRHFRALH 1187 337Y012A0001 100"
            className="w-full resize-none rounded-xl bg-canvas p-3 font-mono text-[12.5px] outline-none focus:ring-2 focus:ring-accent/30"
            aria-label="Boarding pass barcode text"
          />
          <p className="mt-1.5 text-[12px] text-faint">The IATA BCBP text that a barcode scanner app shows for your pass.</p>
          <Button className="mt-3 w-full" variant="secondary" disabled={!text.trim()} onClick={() => onSubmit(text)}>
            Read pass
          </Button>
        </Card>
      )}
    </div>
  );
}

/** Generate a sample (demo) boarding pass as a real PDF417 image, to try upload/scan. */
function SampleCard({ onUse }: { onUse: (raw: string) => void }) {
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);

  const create = async () => {
    setOpen(true);
    // Pick a demo departure that's still comfortably in the future.
    const res = await fetch("/api/airports/GWY/departures").then((r) => r.json()).catch(() => null);
    const flights: Flight[] = res?.data ?? [];
    const soon = Date.now() + 40 * 60_000;
    const f = flights.find((x) => Date.parse(x.estimatedDeparture ?? x.scheduledDeparture) > soon && x.status.category !== "cancelled") ?? flights[0];
    const carrier = f?.airline.iata ?? "LH";
    const number = f?.flightNumber.slice(carrier.length) ?? "1234";
    const text = buildBcbp({
      surname: "Rivera",
      given: "Alex",
      pnr: "GW7Q2K",
      from: "GWY",
      to: f?.destination.iata ?? "MUC",
      carrier,
      flightNumber: number,
      date: new Date(),
      compartment: "Y",
      seat: "23C",
      sequence: 42,
    });
    setRaw(text);
    setLabel(`${carrier} ${number} · GWY → ${f?.destination.iata ?? "MUC"}`);
  };

  useEffect(() => {
    if (raw && canvas.current) drawPdf417(canvas.current, raw, 3).catch(() => undefined);
  }, [raw, open]);

  const download = () => {
    if (!canvas.current) return;
    const a = document.createElement("a");
    a.href = canvas.current.toDataURL("image/png");
    a.download = "gateway-sample-boarding-pass.png";
    a.click();
  };

  return (
    <>
      <button onClick={create} className="mt-6 flex w-full items-center gap-3.5 rounded-[22px] bg-demo-soft p-4 text-left transition active:scale-[0.99]">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-white text-demo">
          <Sparkles size={19} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold tracking-tight text-demo">No pass at hand? Create a sample</span>
          <span className="block text-[13px] leading-snug text-demo/80">A real PDF417 barcode for a simulated GWY flight — save it, then upload it to try the scanner.</span>
        </span>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Sample boarding pass">
        <div className="pb-2">
          <p className="text-[14px] text-muted">{label || "Creating…"}</p>
          <div className="mt-3 rounded-2xl bg-white p-3 ring-1 ring-black/10">
            <canvas ref={canvas} className="mx-auto block h-auto max-w-full [image-rendering:pixelated]" />
          </div>
          <p className="mt-2 text-[12px] text-faint">Simulated pass for the demo airport — not valid for travel. Passenger “Alex Rivera”, seat 23C.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={download} disabled={!raw}>
              <Download size={16} /> Save image
            </Button>
            <Button
              onClick={() => {
                if (!raw) return;
                setOpen(false);
                onUse(raw);
              }}
              disabled={!raw}
            >
              Use this pass
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
