import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { boardingFromRemark, mapSitaFlight, mapStatus, parseFlightNumber, pickRelevant, type SitaFlightRecord } from "@/lib/server/sita/flight-status";

// Shape follows the documented FlightInfo V2 response fields (developer.aero).
const record: SitaFlightRecord = {
  flightIdentifier: {
    operatingCarrier: { iataCode: "LH", icaoCode: "DLH", name: "Lufthansa", flightNumber: "1234" },
    marketingCarriers: [{ iataCode: "LH", flightNumber: "1234", name: "Lufthansa" }],
    aircraft: { model: "A320neo" },
  },
  departure: {
    airport: { iataCode: "FRA", name: "Frankfurt Airport", cityText: "Frankfurt" },
    scheduled: "2026-12-03T18:40:00+01:00",
    estimated: "2026-12-03T19:05:00+01:00",
    terminal: "1",
    gate: "A26",
    gateRemarkText: "Boarding at 18:30",
    status: "DL",
    statusText: "Delayed",
    updates: [{ previous: "A22", current: "A26", received: "2026-12-03T16:00:00Z", updatedField: "gate" }],
  },
  arrival: { airport: { iataCode: "MUC", name: "Munich Airport", cityText: "Munich" }, scheduled: "2026-12-03T19:35:00+01:00" },
  metadata: { lastUpdateTime: "2026-12-03T16:01:00Z" },
};

describe("SITA flight mapping", () => {
  it("parses flight numbers", () => {
    expect(parseFlightNumber("lh 1234")).toEqual({ airline: "LH", number: "1234" });
    expect(parseFlightNumber("U2-0045")).toEqual({ airline: "U2", number: "45" });
    expect(parseFlightNumber("DLH1234")).toEqual({ airline: "DLH", number: "1234" });
    expect(parseFlightNumber("hello")).toBeNull();
  });

  it("maps documented fields into the GATEWAY model", () => {
    const f = mapSitaFlight(record, { airline: "LH", number: "1234" })!;
    expect(f.displayNumber).toBe("LH 1234");
    expect(f.origin.iata).toBe("FRA");
    expect(f.destination.city).toBe("Munich");
    expect(f.gate).toBe("A26");
    expect(f.delayMinutes).toBe(25);
    expect(f.status.category).toBe("delayed");
    expect(f.boardingTime).toBe("2026-12-03T18:30:00+01:00");
    expect(f.boardingTimeSource).toBe("gate-remark");
    expect(f.gateChanges).toEqual([{ from: "A22", to: "A26", at: "2026-12-03T16:00:00Z" }]);
  });

  it("maps Appendix A status codes", () => {
    expect(mapStatus("BD")).toBe("boarding");
    expect(mapStatus("FC")).toBe("final-call");
    expect(mapStatus("CX")).toBe("cancelled");
    expect(mapStatus("ON", 20)).toBe("delayed");
    expect(mapStatus("??")).toBe("unknown");
  });

  it("never invents a boarding time", () => {
    expect(boardingFromRemark(undefined, "2026-12-03T18:40:00+01:00")).toBeNull();
    expect(boardingFromRemark("Go to gate", "2026-12-03T18:40:00+01:00")).toBeNull();
  });

  it("picks the next upcoming departure", () => {
    const a = mapSitaFlight(record)!;
    const b = { ...a, id: "b", scheduledDeparture: "2026-12-04T18:40:00+01:00", estimatedDeparture: null };
    expect(pickRelevant([b, a], new Date("2026-12-03T15:00:00Z"))?.id).toBe(a.id);
  });
});
