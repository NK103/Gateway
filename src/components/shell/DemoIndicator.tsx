"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

interface Status {
  flights: { source: "live" | "demo" };
  waitTimes: { source: "live" | "demo" };
}

/** Small, elegant indicator shown whenever any simulated data is in use. */
export function DemoIndicator() {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => undefined);
  }, []);
  if (!status) return null;
  const allDemo = status.flights.source === "demo";
  const someDemo = allDemo || status.waitTimes.source === "demo";
  if (!someDemo) return null;
  return (
    <Link
      href="/status"
      className="inline-flex items-center gap-1.5 rounded-full bg-demo-soft px-2.5 py-1 text-[11.5px] font-medium text-demo transition hover:brightness-95"
      title="Some or all data is simulated. Tap for details."
    >
      <span className="size-1.5 rounded-full bg-demo" />
      {allDemo ? "Demo environment" : "Partly simulated"}
    </Link>
  );
}
