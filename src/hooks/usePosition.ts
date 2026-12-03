"use client";
import { useStored } from "./useStored";

/**
 * The traveller's starting point. GATEWAY does not claim indoor positioning:
 * the position is always set manually (landmark, map tap or QR marker) and
 * labelled as such.
 */
export type PositionMethod = "default" | "landmark" | "map" | "qr" | "simulated";

export interface ManualPosition {
  nodeId: string;
  method: PositionMethod;
  label: string;
  setAt: string;
}

export function usePosition() {
  const [position, setPosition] = useStored<ManualPosition | null>("gateway.position", null);
  return {
    position,
    setPosition: (nodeId: string, method: PositionMethod, label: string) =>
      setPosition({ nodeId, method, label, setAt: new Date().toISOString() }),
    clearPosition: () => setPosition(null),
  };
}
