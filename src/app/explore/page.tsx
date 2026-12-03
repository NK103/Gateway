import type { Metadata } from "next";
import { Suspense } from "react";
import { OsmExplorer } from "@/components/explore/OsmExplorer";

export const metadata: Metadata = { title: "Explore airports (OpenStreetMap)" };

export default function ExplorePage() {
  return (
    <Suspense fallback={<div className="fixed inset-0 bg-[#f2f2f4]" />}>
      <OsmExplorer />
    </Suspense>
  );
}
