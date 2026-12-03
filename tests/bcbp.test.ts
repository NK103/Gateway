import { describe, expect, it } from "vitest";
import { buildBcbp, displayName, parseBcbp, resolveJulian } from "@/lib/bcbp";

const NOW = new Date("2026-12-03T10:00:00Z");

describe("BCBP parser (IATA Res. 792)", () => {
  it("parses the mandatory items of a real-world style single-leg pass", () => {
    // Classic example from the IATA BCBP implementation guide (mandatory items only).
    const s = "M1DESMARAIS/LUC       EABC123 YULFRAAC 0834 326J001A0025 100";
    const p = parseBcbp(s, NOW);
    expect(p.displayName).toBe("Luc Desmarais");
    expect(p.electronicTicket).toBe(true);
    expect(p.legs).toHaveLength(1);
    const l = p.legs[0];
    expect(l).toMatchObject({ pnr: "ABC123", from: "YUL", to: "FRA", carrier: "AC", flightNumber: "834", julianDate: 326, compartment: "J", cabin: "Business", seat: "1A", sequence: "25" });
    expect(l.date).toBe("2026-11-22");
  });

  it("round-trips a generated pass including conditional data", () => {
    const s = buildBcbp({ surname: "Rivera", given: "Alex Ms", pnr: "GW7Q2K", from: "GWY", to: "MUC", carrier: "LH", flightNumber: "1234", date: NOW, compartment: "Y", seat: "23C", sequence: 42 });
    const p = parseBcbp(s, NOW);
    expect(p.displayName).toBe("Alex Rivera");
    expect(p.version).toBe(6);
    expect(p.issueDate).toBe("2026-12-03");
    const l = p.legs[0];
    expect(l).toMatchObject({ carrier: "LH", flightNumber: "1234", from: "GWY", to: "MUC", seat: "23C", sequence: "42", cabin: "Economy", date: "2026-12-03", freeBaggage: "1PC", fastTrack: false });
  });

  it("parses multi-leg passes", () => {
    const leg = (from: string, to: string, fn: string) => `ABC123 ${from}${to}LH ${fn} 337Y012A0001 100`;
    const s = `M2DOE/JANE            E${leg("ZRH", "FRA", "1187")}${leg("FRA", "JFK", "0400")}`;
    const p = parseBcbp(s, NOW);
    expect(p.legs.map((l) => `${l.from}-${l.to} ${l.carrier}${l.flightNumber}`)).toEqual(["ZRH-FRA LH1187", "FRA-JFK LH400"]);
  });

  it("rejects things that are not boarding passes", () => {
    expect(() => parseBcbp("https://example.com/some-qr", NOW)).toThrow();
    expect(() => parseBcbp("X1DOE/JANE            EABC123 ZRHFRALH 1187 337Y012A0001 100", NOW)).toThrow(/format/);
  });

  it("resolves Julian dates to the nearest year", () => {
    expect(resolveJulian(1, NOW)).toBe("2027-01-01");
    expect(resolveJulian(337, NOW)).toBe("2026-12-03");
    expect(resolveJulian(400, NOW)).toBeNull();
  });

  it("formats passenger names", () => {
    expect(displayName("MÜLLER/ANNA MARIA MRS")).toBe("Anna Maria Müller");
    expect(displayName("SMITH")).toBe("Smith");
  });
});
