import { describe, expect, it } from "vitest";
import {
  mapAirline,
  mapAirport,
  mapConnections,
  mapDistanceKm,
  mapDuration,
  mapFids,
  mapSchedule,
  mapWeather,
  summariseHistory,
  historyDay,
  weatherKind,
} from "@/lib/server/sita/insight-mappers";

// Fixtures follow the example responses on developer.aero (December 2026).

describe("SITA insight mappers", () => {
  it("maps Weather API combined responses (string values, °F → °C)", () => {
    const w = mapWeather(
      {
        temperatureScale: "F",
        currentWeather: { temperature: "77", feelsLikeTemperature: "80", phrase: "Partly sunny", relativeHumidity: "62", windSpeed: "9", windDirection: "SE" },
        weatherForecast: [{ dayName: "Thursday", forecastDate: "2026-12-03T07:00:00-05:00", highTemperatureValue: "81", lowTemperatureValue: "70", phrase: "Thunderstorms", probabilityOfPrecip: "60" }],
      },
      "MIA",
    );
    expect(w.current).toMatchObject({ temperatureC: 25, feelsLikeC: 27, kind: "partly", humidityPct: 62 });
    expect(w.forecast[0]).toMatchObject({ date: "2026-12-03", highC: 27, lowC: 21, kind: "storm", precipPct: 60 });
    expect(weatherKind("Mostly cloudy")).toBe("cloudy");
    expect(weatherKind("Light snow showers")).toBe("snow");
  });

  it("maps Airport and Airline Reference responses", () => {
    const a = mapAirport({ success: true, airports: [{ iataCode: "MIA", icaoCode: "KMIA", name: "Miami International Airport", city: "Miami", countryCode: "US", timezone: "America/New_York", latitude: 25.79, longitude: -80.29 }] }, "MIA");
    expect(a).toMatchObject({ iata: "MIA", city: "Miami", timezone: "America/New_York", lat: 25.79 });
    expect(mapDistanceKm({ distance: "3414.6", units: "MI" })).toBe(5495);
    expect(mapAirline({ success: true, airlines: [{ name: "Virgin Australia", iataCode: "VA", icaoCode: "VOZ", country: "Australia" }] }, "VA")).toMatchObject({ name: "Virgin Australia", icao: "VOZ" });
  });

  it("maps Flight Duration stats with percentiles", () => {
    const d = mapDuration({ originAirport: "JFK", destinationAirport: "MIA", stats: [{ airline: null, average: 189, min: 174, max: 204, percentiles: { "25": 185, "50": 190, "75": 192, "95": 203 }, estimated: false }] });
    expect(d).toMatchObject({ averageMin: 189, minMin: 174, maxMin: 204, p25: 185, p95: 203, estimated: false });
  });

  it("maps Flight Connection routes", () => {
    const c = mapConnections({
      routes: [
        {
          stops: 1,
          route: "CFN-DUB-BKK",
          totalJourneyTimeMinutes: 1350,
          flights: [
            { airlineCode: "EI", flightNumber: "3401", scheduleDeparture: "2020-11-22T10:30:00Z", scheduleArrival: "2020-11-22T11:20:00Z", departure: { iataCode: "CFN" }, arrival: { iataCode: "DUB" }, duration: "50", aircraft: { model: "Airbus A320-214" } },
          ],
        },
      ],
    });
    expect(c[0]).toMatchObject({ route: "CFN-DUB-BKK", stops: 1, totalMinutes: 1350 });
    expect(c[0].legs[0]).toMatchObject({ carrier: "EI", flightNumber: "3401", from: "CFN", to: "DUB", durationMin: 50, aircraft: "Airbus A320-214" });
  });

  it("maps Flight Schedule records", () => {
    const s = mapSchedule({
      schedules: [
        {
          daysOfOperation: ["Monday", "Tuesday", "Thursday"],
          passengerSTD: "0730",
          passengerSTA: "1105",
          passengerDepartureTerminal: "G",
          passengerArrivalTerminal: "0",
          aircraftType: "32B",
          mealService: { mealServicePerClass: [{ mealService: ["Breakfast"], passengerClass: "FirstClass" }, { mealService: ["Snack or Brunch"], passengerClass: "EconomyOrCoach" }] },
        },
      ],
    });
    expect(s).toMatchObject({ daysOfOperation: ["Monday", "Tuesday", "Thursday"], departureTerminal: "G", arrivalTerminal: null, std: "0730", aircraftType: "32B" });
    expect(s?.meals).toEqual([
      { cabin: "First", service: ["Breakfast"] },
      { cabin: "Economy", service: ["Snack or Brunch"] },
    ]);
  });

  it("summarises Historical Flight Status into punctuality", () => {
    const d1 = historyDay("2021-04-01", { flightRecords: [{ departure: { scheduled: "2021-04-01T12:25:00+04:00", actual: "2021-04-01T13:48:00+05:30", status: "DP", statusText: "Departed" } }] });
    expect(d1?.delayMin).toBe(-7);
    const h = summariseHistory([
      d1!,
      { date: "b", scheduled: null, actual: null, delayMin: 40, status: "Departed", cancelled: false },
      { date: "c", scheduled: null, actual: null, delayMin: null, status: "Cancelled", cancelled: true },
    ]);
    expect(h.onTimePct).toBe(33);
    expect(h.averageDelayMin).toBe(20);
  });

  it("maps FIDS boards and hides codeshare duplicates", () => {
    const rows = mapFids(
      {
        flightRecords: [
          { status: "Arrived", statusCode: "AR", airlineName: "KLM Royal Dutch Airlines", airlineCode: "KL", flightNumber: "1386", flight: "KL1386", codeShare: false, originAirportCode: "KBP", originAirportName: "Boryspil International Airport", scheduledDate: "2026-12-03", scheduledTime: "09:10", baggage: "14" },
          { airlineCode: "DL", flightNumber: "9452", codeShare: true },
        ],
      },
      "A",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ flight: "KL1386", airport: "KBP", scheduled: "2026-12-03T09:10:00", baggage: "14", statusCode: "AR" });
  });
});
