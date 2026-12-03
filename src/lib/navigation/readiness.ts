/**
 * Flight readiness: are you on track to reach your gate comfortably?
 */
import type { Flight } from "../types";

export type ReadinessLevel = "relaxed" | "on-time" | "leave-now" | "tight" | "at-risk" | "closed";

export interface Readiness {
  level: ReadinessLevel;
  headline: string;
  message: string;
  /** Minutes until boarding (published or estimated). */
  minutesToBoarding: number;
  minutesToDeparture: number;
  /** Travel = walk + queue, minutes. */
  travelMinutes: number;
  walkMinutes: number;
  queueMinutes: number | null;
  /** Spare minutes after arriving before boarding starts. */
  slackMinutes: number;
  leaveBy: Date;
  boardingAt: Date;
  boardingIsEstimate: boolean;
}

/** Comfort buffer kept in reserve (toilets, a coffee, the unexpected). */
export const COMFORT_BUFFER_MIN = 10;
/** Used only when the flight data carries no boarding time. */
export const TYPICAL_BOARDING_LEAD_MIN = 30;

export function departureTime(f: Flight): Date {
  return new Date(f.actualDeparture ?? f.estimatedDeparture ?? f.scheduledDeparture);
}

export function computeReadiness(
  flight: Flight,
  now: Date,
  walkSeconds: number,
  queueMinutes: number | null,
): Readiness {
  const dep = departureTime(flight);
  const boardingIsEstimate = !flight.boardingTime;
  const boardingAt = flight.boardingTime
    ? new Date(flight.boardingTime)
    : new Date(dep.getTime() - TYPICAL_BOARDING_LEAD_MIN * 60_000);

  const walkMinutes = Math.max(1, Math.round(walkSeconds / 60));
  const travelMinutes = walkMinutes + (queueMinutes ?? 0);
  const minutesToBoarding = Math.round((boardingAt.getTime() - now.getTime()) / 60_000);
  const minutesToDeparture = Math.round((dep.getTime() - now.getTime()) / 60_000);
  const slackMinutes = minutesToBoarding - travelMinutes;
  const leaveBy = new Date(boardingAt.getTime() - (travelMinutes + COMFORT_BUFFER_MIN) * 60_000);

  const base = {
    minutesToBoarding,
    minutesToDeparture,
    travelMinutes,
    walkMinutes,
    queueMinutes,
    slackMinutes,
    leaveBy,
    boardingAt,
    boardingIsEstimate,
  };

  const cat = flight.status.category;
  if (cat === "departed" || cat === "cancelled" || cat === "gate-closed" || cat === "diverted") {
    return {
      ...base,
      level: "closed",
      headline: cat === "cancelled" ? "This flight is cancelled." : cat === "departed" ? "This flight has departed." : cat === "diverted" ? "This flight was diverted." : "The gate has closed.",
      message: "Please check with your airline for the next steps.",
    };
  }

  // Gate closes roughly 15 min before departure (typical; airline-specific).
  const gateCloseSlack = minutesToDeparture - 15 - travelMinutes;

  if (slackMinutes >= COMFORT_BUFFER_MIN + 20) {
    return { ...base, level: "relaxed", headline: "You're on time.", message: `You have about ${fmtDur(slackMinutes - COMFORT_BUFFER_MIN)} to spare before you need to head to the gate.` };
  }
  if (slackMinutes >= COMFORT_BUFFER_MIN) {
    return { ...base, level: "on-time", headline: "You're on time.", message: `Start walking within ${fmtDur(slackMinutes - COMFORT_BUFFER_MIN + 1)} to arrive relaxed.` };
  }
  if (slackMinutes >= 0) {
    return { ...base, level: "leave-now", headline: "Leave now to reach your gate comfortably.", message: `It's about ${travelMinutes} min to your gate${queueMinutes ? `, including security` : ""}.` };
  }
  if (gateCloseSlack >= 0) {
    return { ...base, level: "tight", headline: "Go straight to your gate.", message: "Boarding will likely have started when you arrive, but you should make it." };
  }
  return { ...base, level: "at-risk", headline: "You may miss this flight.", message: "Head to the gate now and contact your airline or airport staff." };
}

export function fmtDur(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}
