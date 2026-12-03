import type { Metadata } from "next";
import { PassView } from "@/components/pass/PassView";

export const metadata: Metadata = { title: "Boarding pass" };

export default function PassPage() {
  return <PassView />;
}
