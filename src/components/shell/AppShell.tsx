"use client";
import clsx from "clsx";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Wordmark } from "./Logo";
import { DemoIndicator } from "./DemoIndicator";
import { TabBar } from "./TabBar";

/**
 * Screen scaffold: a scrolling page inside the phone, a large-title style
 * header (or a back button), and the tab bar at the bottom.
 */
export function AppShell({
  children,
  back,
  title,
  action,
  className,
}: {
  children: ReactNode;
  /** Show a back button. `true` = browser history (falls back to Home); a string = that URL. */
  back?: boolean | string;
  /** Small centred title shown with a back button. */
  title?: string;
  action?: ReactNode;
  className?: string;
}) {
  const router = useRouter();
  const goBack = () => {
    if (typeof back === "string") router.push(back);
    else if (window.history.length > 1) router.back();
    else router.push("/");
  };
  return (
    <>
      <div className="absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-contain" data-scroll-root>
        <header className="sticky top-0 z-40 bg-canvas/80 backdrop-blur-xl backdrop-saturate-150" style={{ paddingTop: "var(--safe-top)" }}>
          <div className="relative flex h-12 items-center justify-between px-4">
            {back ? (
              <button onClick={goBack} className="-ml-1.5 flex items-center gap-0.5 rounded-full py-1 pr-2 text-[16px] font-medium text-accent" aria-label="Back">
                <ChevronLeft size={24} strokeWidth={2.2} />
                Back
              </button>
            ) : (
              <Link href="/" aria-label="GATEWAY home" className="pl-1">
                <Wordmark />
              </Link>
            )}
            {title && <p className="pointer-events-none absolute inset-x-24 truncate text-center text-[16px] font-semibold tracking-tight">{title}</p>}
            <div className="flex items-center gap-2">{action ?? (title ? null : <DemoIndicator />)}</div>
          </div>
        </header>
        <main className={clsx("px-4 pt-2", className)} style={{ paddingBottom: "calc(var(--tabbar-h) + 28px)" }}>
          {children}
        </main>
      </div>
      <TabBar />
    </>
  );
}
