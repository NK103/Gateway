import type { Metadata } from "next";
import { FlightDetailsView } from "@/components/flight/FlightDetailsView";

export async function generateMetadata({ params }: { params: Promise<{ flightNumber: string }> }): Promise<Metadata> {
  const { flightNumber } = await params;
  return { title: decodeURIComponent(flightNumber).toUpperCase() };
}

export default async function FlightPage({ params }: { params: Promise<{ flightNumber: string }> }) {
  const { flightNumber } = await params;
  return <FlightDetailsView flightNumber={decodeURIComponent(flightNumber).toUpperCase().replace(/\s/g, "")} />;
}
