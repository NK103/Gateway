"use client";
import clsx from "clsx";
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Droplets, Moon, Sun, Wind } from "lucide-react";
import type { Section, Weather, WeatherKind } from "@/lib/insights";
import { SourceBadge } from "@/components/ui/SourceBadge";
import { Card } from "@/components/ui/primitives";

const ICON: Record<WeatherKind, typeof Sun> = {
  clear: Sun,
  partly: CloudSun,
  cloudy: Cloud,
  rain: CloudRain,
  storm: CloudLightning,
  snow: CloudSnow,
  fog: CloudFog,
  wind: Wind,
  night: Moon,
};

const SKY: Record<WeatherKind, string> = {
  clear: "from-[#3d8bff] to-[#77b6ff]",
  partly: "from-[#4b84d6] to-[#8db3e6]",
  cloudy: "from-[#6c7a8f] to-[#9aa6b6]",
  rain: "from-[#4a5a72] to-[#7a8ba3]",
  storm: "from-[#353d52] to-[#5d6780]",
  snow: "from-[#7f93b2] to-[#b9c7dc]",
  fog: "from-[#8a94a3] to-[#b6bdc8]",
  wind: "from-[#5d86b8] to-[#9ab8da]",
  night: "from-[#1d2a4a] to-[#3b4f7d]",
};

export function WeatherIcon({ kind, size = 18, className }: { kind: WeatherKind; size?: number; className?: string }) {
  const I = ICON[kind];
  return <I size={size} className={className} />;
}

/** Weather at an airport: current conditions + forecast (SITA Weather API or simulated). */
export function WeatherCard({ section, city, compact }: { section: Section<Weather> | undefined; city: string; compact?: boolean }) {
  if (!section) return <Card className="h-[180px] animate-pulse" />;
  if (!section.ok || !section.data?.current) {
    return (
      <Card className="p-4">
        <p className="text-[15px] font-semibold tracking-tight">Weather in {city}</p>
        <p className="mt-1 text-[13.5px] leading-snug text-muted">{section.ok ? (section.meta.note ?? "No weather available.") : section.error}</p>
      </Card>
    );
  }
  const w = section.data;
  const c = w.current!;
  if (compact) {
    return (
      <Card className="flex items-center gap-3 p-4">
        <span className={clsx("grid size-11 place-items-center rounded-2xl bg-gradient-to-br text-white", SKY[c.kind])}>
          <WeatherIcon kind={c.kind} size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-muted">{city}</p>
          <p className="text-[15px] font-semibold tracking-tight">
            {c.temperatureC != null ? `${c.temperatureC}°` : "—"} · {c.phrase}
          </p>
        </div>
        <SourceBadge meta={section.meta} showTime={false} />
      </Card>
    );
  }
  return (
    <div className="overflow-hidden rounded-[22px] shadow-card">
      <div className={clsx("bg-gradient-to-br p-5 text-white", SKY[c.kind])}>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[14px] font-medium text-white/85">{city}</p>
            <p className="mt-1 text-[52px] leading-none font-light tracking-[-0.04em] tabular">{c.temperatureC != null ? `${c.temperatureC}°` : "—"}</p>
            <p className="mt-1.5 text-[15px] font-medium">{c.phrase}</p>
            {c.feelsLikeC != null && <p className="text-[13px] text-white/75">Feels like {c.feelsLikeC}°</p>}
          </div>
          <WeatherIcon kind={c.kind} size={46} className="opacity-90" />
        </div>
        <div className="mt-4 flex gap-4 text-[12.5px] text-white/85">
          {c.windKph != null && (
            <span className="flex items-center gap-1">
              <Wind size={13} /> {c.windKph} km/h {c.windDirection ?? ""}
            </span>
          )}
          {c.humidityPct != null && (
            <span className="flex items-center gap-1">
              <Droplets size={13} /> {c.humidityPct}%
            </span>
          )}
        </div>
      </div>
      {w.forecast.length > 0 && (
        <div className="bg-white px-4 py-3">
          {w.forecast.slice(0, 5).map((d, i) => (
            <div key={d.date || i} className="flex items-center gap-3 py-1.5 text-[14px]">
              <span className="w-[86px] font-medium">{i === 0 ? "Today" : d.dayName.slice(0, 3)}</span>
              <WeatherIcon kind={d.kind} size={17} className="text-muted" />
              <span className="w-10 text-[12px] text-accent tabular">{d.precipPct != null && d.precipPct >= 20 ? `${d.precipPct}%` : ""}</span>
              <span className="ml-auto text-muted tabular">{d.lowC ?? "—"}°</span>
              <TempBar low={d.lowC} high={d.highC} all={w.forecast} />
              <span className="w-8 text-right font-medium tabular">{d.highC ?? "—"}°</span>
            </div>
          ))}
          <div className="mt-1.5 flex justify-end">
            <SourceBadge meta={section.meta} />
          </div>
        </div>
      )}
    </div>
  );
}

function TempBar({ low, high, all }: { low: number | null; high: number | null; all: Weather["forecast"] }) {
  const lows = all.map((d) => d.lowC ?? 0);
  const highs = all.map((d) => d.highC ?? 0);
  const min = Math.min(...lows);
  const max = Math.max(...highs);
  const span = Math.max(1, max - min);
  if (low == null || high == null) return <span className="h-1 w-20 rounded-full bg-fill" />;
  return (
    <span className="relative h-1 w-20 rounded-full bg-fill">
      <span
        className="absolute inset-y-0 rounded-full bg-gradient-to-r from-[#5aa9ff] to-[#ffb347]"
        style={{ left: `${((low - min) / span) * 100}%`, right: `${100 - ((high - min) / span) * 100}%` }}
      />
    </span>
  );
}
