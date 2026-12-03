/**
 * Small bundled reference table used when the SITA Airport/Airline Reference
 * API is not configured. These are static, publicly known facts (codes, names,
 * time zones, coordinates) — not live data — and are labelled "Reference".
 * GWY is the fictional demo airport.
 */
import type { AirlineInfo, AirportInfo } from "./insights";

type A = [iata: string, icao: string, name: string, city: string, cc: string, tz: string, lat: number | null, lon: number | null];

const AIRPORTS: A[] = [
  // Fictional demo airport: no real-world position, so no distances or real weather.
  ["GWY", "", "Gateway International (Demo)", "Gateway City", "", "UTC", null, null],
  ["MUC", "EDDM", "Munich Airport", "Munich", "DE", "Europe/Berlin", 48.3538, 11.7861],
  ["FRA", "EDDF", "Frankfurt Airport", "Frankfurt", "DE", "Europe/Berlin", 50.0379, 8.5622],
  ["BER", "EDDB", "Berlin Brandenburg", "Berlin", "DE", "Europe/Berlin", 52.3667, 13.5033],
  ["LHR", "EGLL", "London Heathrow", "London", "GB", "Europe/London", 51.47, -0.4543],
  ["LGW", "EGKK", "London Gatwick", "London", "GB", "Europe/London", 51.1537, -0.1821],
  ["CDG", "LFPG", "Paris Charles de Gaulle", "Paris", "FR", "Europe/Paris", 49.0097, 2.5479],
  ["AMS", "EHAM", "Amsterdam Schiphol", "Amsterdam", "NL", "Europe/Amsterdam", 52.3105, 4.7683],
  ["CPH", "EKCH", "Copenhagen Airport", "Copenhagen", "DK", "Europe/Copenhagen", 55.618, 12.656],
  ["ARN", "ESSA", "Stockholm Arlanda", "Stockholm", "SE", "Europe/Stockholm", 59.6519, 17.9186],
  ["OSL", "ENGM", "Oslo Gardermoen", "Oslo", "NO", "Europe/Oslo", 60.1976, 11.1004],
  ["HEL", "EFHK", "Helsinki Airport", "Helsinki", "FI", "Europe/Helsinki", 60.3172, 24.9633],
  ["ZRH", "LSZH", "Zurich Airport", "Zurich", "CH", "Europe/Zurich", 47.4582, 8.5555],
  ["GVA", "LSGG", "Geneva Airport", "Geneva", "CH", "Europe/Zurich", 46.2381, 6.1089],
  ["VIE", "LOWW", "Vienna International", "Vienna", "AT", "Europe/Vienna", 48.1103, 16.5697],
  ["MAD", "LEMD", "Madrid-Barajas", "Madrid", "ES", "Europe/Madrid", 40.4983, -3.5676],
  ["BCN", "LEBL", "Barcelona-El Prat", "Barcelona", "ES", "Europe/Madrid", 41.2974, 2.0833],
  ["LIS", "LPPT", "Lisbon Airport", "Lisbon", "PT", "Europe/Lisbon", 38.7742, -9.1342],
  ["FCO", "LIRF", "Rome Fiumicino", "Rome", "IT", "Europe/Rome", 41.8003, 12.2389],
  ["MXP", "LIMC", "Milan Malpensa", "Milan", "IT", "Europe/Rome", 45.63, 8.7231],
  ["DUB", "EIDW", "Dublin Airport", "Dublin", "IE", "Europe/Dublin", 53.4213, -6.2701],
  ["IST", "LTFM", "Istanbul Airport", "Istanbul", "TR", "Europe/Istanbul", 41.2753, 28.7519],
  ["DXB", "OMDB", "Dubai International", "Dubai", "AE", "Asia/Dubai", 25.2532, 55.3657],
  ["DOH", "OTHH", "Hamad International", "Doha", "QA", "Asia/Qatar", 25.2731, 51.6081],
  ["SIN", "WSSS", "Singapore Changi", "Singapore", "SG", "Asia/Singapore", 1.3644, 103.9915],
  ["HND", "RJTT", "Tokyo Haneda", "Tokyo", "JP", "Asia/Tokyo", 35.5494, 139.7798],
  ["HKG", "VHHH", "Hong Kong International", "Hong Kong", "HK", "Asia/Hong_Kong", 22.308, 113.9185],
  ["JFK", "KJFK", "John F. Kennedy International", "New York", "US", "America/New_York", 40.6413, -73.7781],
  ["EWR", "KEWR", "Newark Liberty", "New York", "US", "America/New_York", 40.6895, -74.1745],
  ["SFO", "KSFO", "San Francisco International", "San Francisco", "US", "America/Los_Angeles", 37.6213, -122.379],
  ["LAX", "KLAX", "Los Angeles International", "Los Angeles", "US", "America/Los_Angeles", 33.9416, -118.4085],
  ["ORD", "KORD", "Chicago O'Hare", "Chicago", "US", "America/Chicago", 41.9742, -87.9073],
  ["MIA", "KMIA", "Miami International", "Miami", "US", "America/New_York", 25.7959, -80.287],
  ["YUL", "CYUL", "Montréal-Trudeau", "Montreal", "CA", "America/Toronto", 45.4706, -73.7408],
  ["SYD", "YSSY", "Sydney Kingsford Smith", "Sydney", "AU", "Australia/Sydney", -33.9399, 151.1753],
];

const AIRLINES: [string, string, string, string][] = [
  ["LH", "DLH", "Lufthansa", "Germany"],
  ["BA", "BAW", "British Airways", "United Kingdom"],
  ["AF", "AFR", "Air France", "France"],
  ["KL", "KLM", "KLM Royal Dutch Airlines", "Netherlands"],
  ["SK", "SAS", "SAS Scandinavian Airlines", "Sweden"],
  ["UA", "UAL", "United Airlines", "United States"],
  ["AA", "AAL", "American Airlines", "United States"],
  ["DL", "DAL", "Delta Air Lines", "United States"],
  ["EK", "UAE", "Emirates", "United Arab Emirates"],
  ["QR", "QTR", "Qatar Airways", "Qatar"],
  ["TP", "TAP", "TAP Air Portugal", "Portugal"],
  ["LX", "SWR", "SWISS", "Switzerland"],
  ["OS", "AUA", "Austrian Airlines", "Austria"],
  ["IB", "IBE", "Iberia", "Spain"],
  ["AY", "FIN", "Finnair", "Finland"],
  ["EI", "EIN", "Aer Lingus", "Ireland"],
  ["TK", "THY", "Turkish Airlines", "Turkey"],
  ["SQ", "SIA", "Singapore Airlines", "Singapore"],
  ["AC", "ACA", "Air Canada", "Canada"],
  ["U2", "EZY", "easyJet", "United Kingdom"],
  ["FR", "RYR", "Ryanair", "Ireland"],
  ["VY", "VLG", "Vueling", "Spain"],
  ["AZ", "ITY", "ITA Airways", "Italy"],
  ["NH", "ANA", "All Nippon Airways", "Japan"],
  ["CX", "CPA", "Cathay Pacific", "Hong Kong"],
  ["QF", "QFA", "Qantas", "Australia"],
];

export function referenceAirport(code: string): AirportInfo | null {
  const c = code.toUpperCase();
  const a = AIRPORTS.find((x) => x[0] === c || x[1] === c);
  if (!a) return null;
  return { iata: a[0], icao: a[1] || null, name: a[2], city: a[3], countryCode: a[4] || null, country: null, timezone: a[5], lat: a[6], lon: a[7] };
}

export function referenceAirline(code: string): AirlineInfo | null {
  const c = code.toUpperCase();
  const a = AIRLINES.find((x) => x[0] === c || x[1] === c);
  return a ? { iata: a[0], icao: a[1], name: a[2], country: a[3] } : null;
}

/** Great-circle distance in km (haversine). */
export function distanceKm(a: { lat?: number | null; lon?: number | null }, b: { lat?: number | null; lon?: number | null }) {
  if (a.lat == null || a.lon == null || b.lat == null || b.lon == null) return null;
  const R = 6371;
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}
