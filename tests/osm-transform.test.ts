import { describe, expect, it } from "vitest";
import { buildOverpassQuery, categorize, parseLevels, transformOverpass, type OverpassResponse } from "@/lib/osm/transform";

// SYNTHETIC fixture in Overpass JSON format — not real OSM data.
const fixture: OverpassResponse = {
  osm3s: { timestamp_osm_base: "2026-12-01T00:00:00Z" },
  elements: [
    { type: "way", id: 1, tags: { aeroway: "aerodrome", iata: "XXX", name: "Test Airport" }, center: { lat: 1, lon: 2 } },
    { type: "node", id: 10, lat: 1.001, lon: 2.001, tags: { aeroway: "gate", ref: "A1", level: "1" } },
    { type: "node", id: 11, lat: 1.002, lon: 2.002, tags: { aeroway: "gate" } },
    { type: "node", id: 12, lat: 1.003, lon: 2.003, tags: { amenity: "toilets", level: "0;1" } },
    { type: "node", id: 13, lat: 1.004, lon: 2.004, tags: { shop: "books", name: "Books" } },
    { type: "way", id: 20, tags: { highway: "footway", indoor: "yes", level: "1" }, geometry: [{ lat: 1, lon: 2 }, { lat: 1.001, lon: 2.001 }] },
    { type: "way", id: 21, tags: { aeroway: "terminal", name: "T1" }, geometry: [{ lat: 1, lon: 2 }, { lat: 1, lon: 2.01 }, { lat: 1.01, lon: 2.01 }, { lat: 1, lon: 2 }] },
    { type: "node", id: 30, lat: 1, lon: 2, tags: { natural: "tree" } },
  ],
};

describe("OSM transform", () => {
  it("parses level tags", () => {
    expect(parseLevels("1")).toEqual([1]);
    expect(parseLevels("0;1")).toEqual([0, 1]);
    expect(parseLevels("-1-1")).toEqual([-1, 0, 1]);
    expect(parseLevels(undefined)).toEqual([]);
  });

  it("categorises airport tags", () => {
    expect(categorize({ aeroway: "gate" })).toBe("gate");
    expect(categorize({ highway: "elevator" })).toBe("elevator");
    expect(categorize({ amenity: "cafe" })).toBe("restaurant");
    expect(categorize({ natural: "tree" })).toBeNull();
  });

  it("transforms features and reports honest quality", () => {
    const d = transformOverpass("xxx", fixture);
    expect(d.airport).toMatchObject({ iata: "XXX", name: "Test Airport", osmId: "way/1" });
    expect(d.features.features).toHaveLength(6);
    const terminal = d.features.features.find((f) => f.id === "way/21")!;
    expect(terminal.geometry.type).toBe("Polygon");
    expect(d.quality.gates).toBe(2);
    expect(d.quality.gatesWithRef).toBe(1);
    expect(d.quality.routingReady).toBe(false);
    expect(d.quality.limitations.join(" ")).toMatch(/security checkpoints/);
    expect(d.attribution).toMatch(/OpenStreetMap contributors/);
  });

  it("sanitises the IATA code in Overpass QL", () => {
    expect(buildOverpassQuery('zr"h;')).toContain('"iata"="ZRH"');
  });
});
