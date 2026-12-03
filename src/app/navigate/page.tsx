import type { Metadata } from "next";
import { Suspense } from "react";
import { NavigateView } from "@/components/navigate/NavigateView";

export const metadata: Metadata = { title: "Navigate" };

export default function NavigatePage() {
  return (
    <Suspense fallback={<div className="fixed inset-0 bg-[#e9ebef]" />}>
      <NavigateView />
    </Suspense>
  );
}
