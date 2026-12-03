"use client";
import clsx from "clsx";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { PlaneLanding, PlaneTakeoff, Search } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { Card, Segmented, Skeleton } from "@/components/ui/primitives";
import { SourceBadge } from "@/components/ui/SourceBadge";
import { useApi } from "@/hooks/useApi";
import { useTrip } from "@/hooks/useTrip";
import type { BoardRow } from "@/lib/insights";
import { formatClock } from "@/lib/format";

const TONE: Record<string, string> = {
  DL: "text-warn",
  CX: "text-stop",
  BD: "text-accent",
  FC: "text-stop",
  GC: "text-muted",
  DP: "text-muted",
  LD: "text-go",
  AR: "text-go",
};

/** Airport departures/arrivals board (SITA Flight Information Display API). */
export function BoardView() {
  const params = useSearchParams();
  const router = useRouter();
  const iata = (params.get("iata") ?? "GWY").toUpperCase();
  const [dir, setDir] = useState<"D" | "A">(params.get("direction") === "A" ? "A" : "D");
  const [q, setQ] = useState("");
  const [airport, setAirport] = useState(iata);
  const { data, meta, error, loading } = useApi<BoardRow[] | null>(`/api/board/${iata}?direction=${dir}`, 60_000);
  const { trip } = useTrip();
  const rows = (data ?? []).filter((r) => !q || `${r.flight} ${r.city} ${r.airline} ${r.airport}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <AppShell back title="Flight board">
      <div className="pt-2">
        <div className="flex items-end justify-between">
          <div>
            <h1 className="text-[30px] leading-tight font-semibold tracking-[-0.03em]">{dir === "D" ? "Departures" : "Arrivals"}</h1>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (/^[A-Za-z]{3}$/.test(airport)) router.replace(`/board?iata=${airport.toUpperCase()}&direction=${dir}`);
              }}
              className="mt-0.5 flex items-center gap-1 text-[14px] text-muted"
            >
              Airport
              <input
                value={airport}
                onChange={(e) => setAirport(e.target.value.toUpperCase().slice(0, 3))}
                className="w-12 rounded-md bg-transparent px-1 font-semibold text-ink uppercase outline-none focus:bg-white focus:ring-1 focus:ring-black/10"
                aria-label="Airport IATA code"
              />
            </form>
          </div>
          <SourceBadge meta={meta} />
        </div>
        <Segmented
          className="mt-4"
          value={dir}
          onChange={(v) => {
            setDir(v);
            router.replace(`/board?iata=${iata}&direction=${v}`, { scroll: false });
          }}
          options={[
            { value: "D", label: <span className="flex items-center justify-center gap-1.5"><PlaneTakeoff size={14} /> Departures</span> },
            { value: "A", label: <span className="flex items-center justify-center gap-1.5"><PlaneLanding size={14} /> Arrivals</span> },
          ]}
        />
        <label className="mt-3 flex h-10 items-center gap-2 rounded-xl bg-fill px-3 text-muted">
          <Search size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Flight, city or airline" className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-faint" />
        </label>

        {loading && !data ? (
          <div className="mt-4 space-y-2">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-[62px] rounded-2xl" />
            ))}
          </div>
        ) : error ? (
          <Card className="mt-4 p-4 text-[14px] text-muted">{error}</Card>
        ) : !data ? (
          <Card className="mt-4 p-4 text-[14px] leading-snug text-muted">{meta?.note ?? "No board available for this airport."}</Card>
        ) : (
          <Card className="mt-4 divide-y divide-hairline overflow-hidden">
            {rows.map((r) => {
              const mine = trip?.flightNumber === r.flight.replace(/\s/g, "");
              const late = r.estimated && r.scheduled && Date.parse(r.estimated) - Date.parse(r.scheduled) >= 5 * 60_000;
              const inner = (
                <div className={clsx("flex items-center gap-3 px-4 py-3", mine && "bg-accent-soft")}>
                  <div className="w-[52px] shrink-0">
                    <p className={clsx("text-[16px] font-semibold tabular", late && "text-faint line-through decoration-1")}>{formatClock(r.scheduled)}</p>
                    {late && <p className="text-[13px] font-semibold text-warn tabular">{formatClock(r.estimated)}</p>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold tracking-tight">{r.city || r.airport}</p>
                    <p className="truncate text-[12.5px] text-muted">
                      {r.flight} · {r.airline}
                      {r.codeshares.length ? ` · +${r.codeshares.length}` : ""}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[15px] font-semibold tabular">{dir === "D" ? (r.gate ?? "—") : r.baggage ? `Belt ${r.baggage}` : "—"}</p>
                    <p className={clsx("text-[12px] font-medium", TONE[r.statusCode] ?? "text-muted")}>{r.status}</p>
                  </div>
                </div>
              );
              return dir === "D" && iata === "GWY" ? (
                <Link key={r.id} href={`/flights/${r.flight.replace(/\s/g, "")}`} className="block transition active:bg-canvas">
                  {inner}
                </Link>
              ) : (
                <div key={r.id}>{inner}</div>
              );
            })}
            {!rows.length && <p className="px-4 py-6 text-center text-[14px] text-muted">No flights match “{q}”.</p>}
          </Card>
        )}
        <p className="mt-3 px-1 text-[12px] leading-snug text-faint">
          {meta?.source === "demo" ? "Simulated board for the demo airport. Connect the SITA Flight Information Display API for any airport worldwide." : "From the SITA Flight Information Display API."}
        </p>
      </div>
    </AppShell>
  );
}
