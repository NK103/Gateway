"use client";
import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Home, Map, ScanLine, ShieldCheck } from "lucide-react";

const TABS = [
  { href: "/", label: "Home", icon: Home, match: (p: string) => p === "/" || p.startsWith("/flights") || p.startsWith("/board") || p.startsWith("/status") },
  { href: "/navigate", label: "Map", icon: Map, match: (p: string) => p.startsWith("/navigate") },
  { href: "/pass", label: "Pass", icon: ScanLine, match: (p: string) => p.startsWith("/pass") || p.startsWith("/trip") },
  { href: "/security", label: "Security", icon: ShieldCheck, match: (p: string) => p.startsWith("/security") },
  { href: "/explore", label: "Explore", icon: Compass, match: (p: string) => p.startsWith("/explore") },
];

/** iOS-style tab bar, always at the bottom of the phone. */
export function TabBar() {
  const path = usePathname() ?? "/";
  return (
    <nav
      id="gw-tabbar"
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-black/[0.06] bg-white/[0.86] backdrop-blur-2xl backdrop-saturate-150"
      style={{ height: "var(--tabbar-h)" }}
    >
      <ul className="mx-auto flex h-[56px] max-w-md items-stretch justify-around px-2">
        {TABS.map((t) => {
          const active = t.match(path);
          const center = t.href === "/pass";
          return (
            <li key={t.href} className="flex-1">
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={clsx("flex h-full flex-col items-center justify-center gap-[3px] text-[10.5px] font-semibold tracking-tight transition-colors", active ? "text-accent" : "text-faint hover:text-muted")}
              >
                {center ? (
                  <span className={clsx("grid size-[30px] place-items-center rounded-[10px] transition", active ? "bg-accent text-white" : "bg-ink text-white")}>
                    <t.icon size={17} strokeWidth={2.3} />
                  </span>
                ) : (
                  <t.icon size={23} strokeWidth={active ? 2.3 : 1.9} />
                )}
                <span>{t.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
