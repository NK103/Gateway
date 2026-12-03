"use client";
import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { DoorOpen, Loader2, MapPin, Plane, Search, X } from "lucide-react";
import type { Flight } from "@/lib/types";
import { EXPLORER_AIRPORTS } from "@/lib/osm/airports";
import { formatClock } from "@/lib/format";
import { useAirportMap } from "@/hooks/useAirport";
import { PoiIcon, POI_LABEL } from "@/components/map/poi-style";

interface Suggestion {
  key: string;
  group: "Flights" | "Gates" | "Places" | "Airports";
  title: string;
  subtitle: string;
  href: string;
  icon: React.ReactNode;
}

const PLACE_WORDS: Record<string, string[]> = {
  toilets: ["toilet", "restroom", "wc", "bathroom", "loo"],
  cafe: ["coffee", "cafe", "café"],
  restaurant: ["food", "restaurant", "eat", "lunch", "dinner"],
  pharmacy: ["pharmacy", "medicine"],
  lounge: ["lounge"],
  shop: ["shop", "store", "newsstand"],
  duty_free: ["duty free", "dutyfree"],
  water: ["water", "refill"],
  information: ["info", "help", "information"],
};

export function SearchBox({ autoFocus = false, size = "lg" }: { autoFocus?: boolean; size?: "lg" | "md" }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const map = useAirportMap().data;
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setFlights([]);
      return;
    }
    setLoading(true);
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/flights?q=${encodeURIComponent(query)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((j) => setFlights(j.data ?? []))
        .catch(() => undefined)
        .finally(() => setLoading(false));
    }, 180);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const suggestions = useMemo<Suggestion[]>(() => {
    const query = q.trim().toLowerCase();
    if (!query) return [];
    const out: Suggestion[] = [];
    for (const f of flights.slice(0, 5)) {
      out.push({
        key: `f-${f.id}`,
        group: "Flights",
        title: `${f.displayNumber} · ${f.destination.city || f.destination.name}`,
        subtitle: `${f.airline.name} · ${formatClock(f.estimatedDeparture ?? f.scheduledDeparture)} · Gate ${f.gate ?? "TBA"}`,
        href: `/flights/${f.flightNumber}`,
        icon: <Plane size={16} className="rotate-45" />,
      });
    }
    const gm = query.match(/^(?:gate\s*)?([abc])\s*(\d{0,2})$/i);
    if (map && gm) {
      const prefix = (gm[1] + gm[2]).toUpperCase();
      for (const g of map.gates.filter((x) => x.code.startsWith(prefix)).slice(0, gm[2] ? 3 : 4)) {
        out.push({
          key: `g-${g.code}`,
          group: "Gates",
          title: `Gate ${g.code}`,
          subtitle: `Pier ${g.pier} · ${g.floor === 0 ? "Level 0 · bus gate" : "Level 1"} · Gateway International`,
          href: `/navigate?gate=${g.code}`,
          icon: <DoorOpen size={16} />,
        });
      }
    }
    if (map) {
      for (const [cat, words] of Object.entries(PLACE_WORDS)) {
        if (words.some((w) => w.startsWith(query) || query.startsWith(w))) {
          out.push({
            key: `p-${cat}`,
            group: "Places",
            title: `Nearest ${POI_LABEL[cat as keyof typeof POI_LABEL]?.toLowerCase() ?? cat}`,
            subtitle: "Route from your position · Gateway International",
            href: `/navigate?category=${cat}`,
            icon: <PoiIcon category={cat as never} size={15} />,
          });
        }
      }
    }
    const airports = [{ iata: "GWY", name: "Gateway International", city: "Demo airport · routable", center: [0, 0] as [number, number] }, ...EXPLORER_AIRPORTS];
    for (const a of airports) {
      if (a.iata.toLowerCase() === query || a.name.toLowerCase().includes(query) || a.city.toLowerCase().includes(query)) {
        out.push({
          key: `a-${a.iata}`,
          group: "Airports",
          title: `${a.name} (${a.iata})`,
          subtitle: a.iata === "GWY" ? "Indoor map · navigation" : `${a.city} · OpenStreetMap data`,
          href: a.iata === "GWY" ? "/navigate" : `/explore?iata=${a.iata}`,
          icon: <MapPin size={16} />,
        });
      }
    }
    return out.slice(0, 9);
  }, [q, flights, map]);

  useEffect(() => setActive(0), [suggestions.length]);

  const go = (s?: Suggestion) => {
    if (s) {
      setOpen(false);
      router.push(s.href);
      return;
    }
    const v = q.trim().toUpperCase().replace(/\s+/g, "");
    if (/^[A-Z0-9]{2}\d{1,4}$/.test(v)) router.push(`/flights/${v}`);
  };

  const grouped = suggestions.reduce<Record<string, Suggestion[]>>((acc, s) => {
    (acc[s.group] ??= []).push(s);
    return acc;
  }, {});

  return (
    <div ref={boxRef} className="relative">
      <div
        className={clsx(
          "flex items-center gap-3 rounded-[20px] bg-white px-4 shadow-card ring-1 ring-black/[0.05] transition focus-within:ring-2 focus-within:ring-accent/40",
          size === "lg" ? "h-[60px]" : "h-12",
        )}
      >
        <Search size={size === "lg" ? 20 : 18} className="shrink-0 text-faint" strokeWidth={2.2} />
        <input
          autoFocus={autoFocus}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, suggestions.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter") {
              go(suggestions[active]);
            } else if (e.key === "Escape") setOpen(false);
          }}
          placeholder="Where are you flying?"
          aria-label="Search flights, gates, destinations or airports"
          className={clsx("min-w-0 flex-1 bg-transparent font-medium tracking-tight outline-none placeholder:text-faint", size === "lg" ? "text-[17px]" : "text-[15px]")}
        />
        {loading && <Loader2 size={16} className="animate-spin text-faint" />}
        {q && !loading && (
          <button onClick={() => setQ("")} className="rounded-full p-1 text-faint hover:bg-fill" aria-label="Clear">
            <X size={16} />
          </button>
        )}
      </div>

      <AnimatePresence>
        {open && q.trim().length >= 1 && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-[20px] bg-white/95 shadow-float ring-1 ring-black/5 backdrop-blur-xl"
          >
            {suggestions.length === 0 ? (
              <div className="px-5 py-6 text-center text-[14px] text-muted">
                {loading ? "Searching…" : q.trim().length < 2 ? "Keep typing…" : "No matches. Try a flight number like LH1234, a city, or a gate like A7."}
              </div>
            ) : (
              <div className="max-h-[60vh] overflow-y-auto py-2">
                {Object.entries(grouped).map(([group, items]) => (
                  <div key={group}>
                    <p className="px-5 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.07em] text-faint">{group}</p>
                    {items.map((s) => {
                      const idx = suggestions.indexOf(s);
                      return (
                        <button
                          key={s.key}
                          onMouseEnter={() => setActive(idx)}
                          onClick={() => go(s)}
                          className={clsx("flex w-full items-center gap-3 px-5 py-2.5 text-left transition", idx === active && "bg-fill")}
                        >
                          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-canvas text-ink">{s.icon}</span>
                          <span className="min-w-0">
                            <span className="block truncate text-[15px] font-medium tracking-tight">{s.title}</span>
                            <span className="block truncate text-[12.5px] text-muted">{s.subtitle}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
