import type { Airport, XY } from "./types";

const M_PER_DEG_LAT = 111_320;

/** Project local airport metres to [lng, lat] (equirectangular, fine at terminal scale). */
export function toLngLat(airport: Pick<Airport, "origin" | "bearing">, p: XY): [number, number] {
  const b = (airport.bearing * Math.PI) / 180;
  const x = p.x * Math.cos(b) + p.y * Math.sin(b);
  const y = -p.x * Math.sin(b) + p.y * Math.cos(b);
  const lat = airport.origin.lat + y / M_PER_DEG_LAT;
  const lng = airport.origin.lng + x / (M_PER_DEG_LAT * Math.cos((airport.origin.lat * Math.PI) / 180));
  return [lng, lat];
}

export function fromLngLat(airport: Pick<Airport, "origin" | "bearing">, lng: number, lat: number): XY {
  const y0 = (lat - airport.origin.lat) * M_PER_DEG_LAT;
  const x0 = (lng - airport.origin.lng) * M_PER_DEG_LAT * Math.cos((airport.origin.lat * Math.PI) / 180);
  const b = (airport.bearing * Math.PI) / 180;
  return { x: x0 * Math.cos(b) - y0 * Math.sin(b), y: x0 * Math.sin(b) + y0 * Math.cos(b) };
}
