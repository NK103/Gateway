/** Curated airports for the OSM explorer (centre coordinates for the initial view). */
export interface ExplorerAirport {
  iata: string;
  name: string;
  city: string;
  center: [number, number]; // [lng, lat]
}

export const EXPLORER_AIRPORTS: ExplorerAirport[] = [
  { iata: "ZRH", name: "Zurich Airport", city: "Zurich", center: [8.5555, 47.4582] },
  { iata: "MUC", name: "Munich Airport", city: "Munich", center: [11.7861, 48.3538] },
  { iata: "FRA", name: "Frankfurt Airport", city: "Frankfurt", center: [8.5622, 50.0379] },
  { iata: "AMS", name: "Amsterdam Schiphol", city: "Amsterdam", center: [4.7683, 52.3105] },
  { iata: "LHR", name: "London Heathrow", city: "London", center: [-0.4543, 51.47] },
  { iata: "CDG", name: "Paris Charles de Gaulle", city: "Paris", center: [2.5479, 49.0097] },
  { iata: "SFO", name: "San Francisco International", city: "San Francisco", center: [-122.379, 37.6213] },
  { iata: "SIN", name: "Singapore Changi", city: "Singapore", center: [103.9915, 1.3644] },
];
