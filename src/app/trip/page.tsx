import type { Metadata } from "next";
import { TripView } from "@/components/trip/TripView";

export const metadata: Metadata = { title: "My trip" };

export default function TripPage() {
  return <TripView />;
}
