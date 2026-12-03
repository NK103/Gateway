"use client";
import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Home, Map, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Wordmark } from "./Logo";
import { DemoIndicator } from "./DemoIndicator";

const NAV = [
  { href: "/", label: "Home", icon: Home },
  { href: "/navigate", label: "Map", icon: Map },
  { href: "/security", label: "Security", icon: ShieldCheck },
  { href: "/explore", label: "Explore", icon: Compass },
];

export function AppShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const path = usePathname();
  return (
    <div className="min-h-dvh pb-28 md:pb-12">
      <header className="sticky top-0 z-40 border-b border-transparent bg-canvas/80 backdrop-blur-xl">
        <div className={clsx("mx-auto flex h-16 items-center justify-between px-5", wide ? "max-w-6xl" : "max-w-5xl")}>
          <Link href="/" aria-label="GATEWAY home">
            <Wordmark />
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={clsx(
                  "rounded-full px-3.5 py-1.5 text-[14px] font-medium tracking-tight transition",
                  path === n.href ? "bg-white text-ink shadow-sm ring-1 ring-black/5" : "text-muted hover:text-ink",
                )}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <DemoIndicator />
        </div>
      </header>
      <main className={clsx("mx-auto px-5", wide ? "max-w-6xl" : "max-w-5xl")}>{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-center pb-[max(env(safe-area-inset-bottom),14px)] md:hidden">
        <div className="flex gap-1 rounded-full bg-white/85 p-1.5 shadow-float ring-1 ring-black/5 backdrop-blur-xl">
          {NAV.map((n) => {
            const active = path === n.href;
            return (
              <Link
                key={n.href}
                href={n.href}
                className={clsx(
                  "flex h-11 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold tracking-tight transition",
                  active ? "bg-ink text-white" : "text-muted",
                )}
              >
                <n.icon size={17} strokeWidth={2.2} />
                {active && <span>{n.label}</span>}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
