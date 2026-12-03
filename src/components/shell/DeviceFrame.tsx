"use client";
import { useEffect, useState, type ReactNode } from "react";
import { QrCode } from "lucide-react";
import { Wordmark } from "./Logo";

/**
 * Phone frame. On a phone the app fills the screen; on desktop it renders
 * inside a device with a status bar, Dynamic Island and home indicator.
 */
export function DeviceFrame({ children }: { children: ReactNode }) {
  return (
    <div className="gw-stage">
      <DesktopAside />
      <div className="gw-device">
        <div id="gw-screen" className="gw-screen">
          <StatusBar />
          {children}
          <div className="gw-home-indicator gw-device-chrome" />
        </div>
      </div>
    </div>
  );
}

function StatusBar() {
  const [time, setTime] = useState("");
  useEffect(() => {
    const f = () => setTime(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M$/i, ""));
    f();
    const t = setInterval(f, 15_000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="gw-statusbar" aria-hidden>
      <span className="tabular w-[54px] text-center">{time}</span>
      <span className="gw-island" />
      <span className="flex items-center gap-[6px]">
        <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor">
          <rect x="0" y="8" width="3" height="4" rx="1" />
          <rect x="5" y="5.5" width="3" height="6.5" rx="1" />
          <rect x="10" y="3" width="3" height="9" rx="1" />
          <rect x="15" y="0" width="3" height="12" rx="1" />
        </svg>
        <svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor">
          <path d="M8 2.2c2.3 0 4.4.9 6 2.4l1.2-1.3A10.4 10.4 0 0 0 8 .4 10.4 10.4 0 0 0 .8 3.3L2 4.6a8.6 8.6 0 0 1 6-2.4Zm0 3.6c1.3 0 2.6.5 3.5 1.4l1.2-1.3A6.8 6.8 0 0 0 8 4a6.8 6.8 0 0 0-4.7 1.9l1.2 1.3c.9-.9 2.2-1.4 3.5-1.4Zm0 3.5c-.6 0-1.1.2-1.5.6L8 11.6l1.5-1.7c-.4-.4-.9-.6-1.5-.6Z" />
        </svg>
        <svg width="27" height="13" viewBox="0 0 27 13" fill="none">
          <rect x="0.5" y="0.5" width="23" height="12" rx="3.8" stroke="currentColor" opacity="0.4" />
          <rect x="2" y="2" width="17" height="9" rx="2.5" fill="currentColor" />
          <path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2Z" fill="currentColor" opacity="0.45" />
        </svg>
      </span>
    </div>
  );
}

/** A quiet caption beside the phone on wide screens. */
function DesktopAside() {
  return (
    <aside className="gw-aside hidden w-[300px] shrink-0" aria-hidden>
      <Wordmark />
      <p className="mt-5 text-[28px] leading-[1.1] font-semibold tracking-[-0.03em]">From the terminal door to your gate, calmly.</p>
      <p className="mt-4 text-[15px] leading-relaxed text-muted">
        GATEWAY is a phone app. This browser preview shows it at iPhone size — scan or upload a boarding pass, or enter a flight number, and everything about your trip appears.
      </p>
      <div className="mt-8 flex items-center gap-3 rounded-2xl bg-white/70 p-4 ring-1 ring-black/5 backdrop-blur">
        <span className="grid size-10 place-items-center rounded-xl bg-ink text-white">
          <QrCode size={20} />
        </span>
        <p className="text-[13px] leading-snug text-muted">Tip: on the Pass tab, “Create sample pass” makes a real barcode you can upload to try the scanner.</p>
      </div>
    </aside>
  );
}
