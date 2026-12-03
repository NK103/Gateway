/**
 * IATA Bar Coded Boarding Pass (BCBP) parser — IATA Resolution 792, format "M".
 *
 * The barcode on almost every boarding pass (PDF417, Aztec or QR) carries the
 * same fixed-width text. Layout of the mandatory items:
 *
 *   Unique (23 chars, once)
 *     [0]      Format code            "M"
 *     [1]      Number of legs encoded "1".."4"
 *     [2..21]  Passenger name         "DOE/JANE MS         " (20)
 *     [22]     Electronic ticket ind. "E"
 *   Repeated per leg (37 chars)
 *     PNR (7) · From (3) · To (3) · Operating carrier (3) · Flight number (5)
 *     Date of flight, Julian (3) · Compartment (1) · Seat (4)
 *     Check-in sequence (5) · Passenger status (1)
 *     Size of the conditional/airline field that follows (2, hex)
 *
 * Conditional items (version 2+) are parsed opportunistically; a pass that
 * omits them still parses. Nothing here touches the network — parsing
 * happens on the device.
 */

export interface BcbpLeg {
  pnr: string;
  from: string;
  to: string;
  carrier: string;
  /** Flight number without leading zeros, plus any operational suffix ("123", "1234A"). */
  flightNumber: string;
  /** Day of year (1–366) as encoded on the pass. */
  julianDate: number;
  /** Resolved calendar date (yyyy-mm-dd) of the flight, in the departure airport's local calendar. */
  date: string | null;
  compartment: string;
  cabin: string;
  seat: string | null;
  sequence: string | null;
  passengerStatus: string;
  marketingCarrier?: string;
  frequentFlyerAirline?: string;
  frequentFlyerNumber?: string;
  freeBaggage?: string;
  fastTrack?: boolean;
}

export interface BoardingPass {
  format: "M";
  passengerName: string;
  /** "Jane Doe" style, title-cased, titles stripped. */
  displayName: string;
  electronicTicket: boolean;
  legs: BcbpLeg[];
  version?: number;
  issueDate?: string | null;
  hasSecurityData: boolean;
}

export class BcbpError extends Error {}

const CABINS: Record<string, string> = {
  F: "First", A: "First", P: "First",
  J: "Business", C: "Business", D: "Business", I: "Business", Z: "Business", R: "Business",
  W: "Premium Economy", E: "Premium Economy",
  Y: "Economy", B: "Economy", H: "Economy", K: "Economy", L: "Economy", M: "Economy", N: "Economy",
  Q: "Economy", S: "Economy", T: "Economy", U: "Economy", V: "Economy", X: "Economy", G: "Economy", O: "Economy",
};

const TITLES = /\s+(MR|MRS|MS|MISS|MSTR|DR|PROF|CHD|INF)$/;

export function cabinFor(code: string) {
  return CABINS[code.toUpperCase()] ?? "Cabin " + code;
}

function hex(s: string): number {
  const n = parseInt(s, 16);
  if (!Number.isFinite(n) || n < 0) throw new BcbpError(`Invalid field size "${s}"`);
  return n;
}

function titleCase(s: string) {
  return s.toLowerCase().replace(/(^|[\s\-'])([a-z])/g, (_, a, b) => a + b.toUpperCase());
}

export function displayName(raw: string) {
  const [surname, given = ""] = raw.trim().split("/");
  const g = given.trim().replace(TITLES, "");
  return titleCase([g, surname].filter(Boolean).join(" ").trim());
}

/** Turn a Julian day-of-year into the nearest sensible calendar date around `now`. */
export function resolveJulian(day: number, now = new Date(), yearHint?: number): string | null {
  if (!Number.isInteger(day) || day < 1 || day > 366) return null;
  const fromYear = (y: number) => {
    const d = new Date(Date.UTC(y, 0, 1));
    d.setUTCDate(day);
    return d.getUTCFullYear() === y ? d : null;
  };
  const candidates: Date[] = [];
  const base = now.getUTCFullYear();
  const years = yearHint != null ? [yearHint] : [base - 1, base, base + 1];
  for (const y of years) {
    const d = fromYear(y);
    if (d) candidates.push(d);
  }
  if (!candidates.length) return null;
  // Boarding passes are issued at most ~1 day ahead of travel for check-in, but
  // people also keep old ones: prefer the closest date, biased to the recent past/near future.
  const t = now.getTime();
  candidates.sort((a, b) => Math.abs(a.getTime() - t) - Math.abs(b.getTime() - t));
  return candidates[0].toISOString().slice(0, 10);
}

/** Decode the "date of issue" (YDDD — last digit of the year + Julian day). */
function issueDateFrom(yddd: string, now: Date): { date: string | null; year: number | null } {
  if (!/^\d{4}$/.test(yddd)) return { date: null, year: null };
  const digit = Number(yddd[0]);
  const day = Number(yddd.slice(1));
  const decade = Math.floor(now.getUTCFullYear() / 10) * 10;
  let year = decade + digit;
  if (year > now.getUTCFullYear() + 1) year -= 10;
  return { date: resolveJulian(day, now, year), year };
}

export function parseBcbp(input: string, now = new Date()): BoardingPass {
  const raw = input.replace(/\r?\n/g, "").replace(/^\]\w\d/, ""); // strip AIM symbology id if a scanner left it
  if (raw.length < 60) throw new BcbpError("This doesn't look like a boarding pass barcode (too short).");
  if (raw[0] !== "M") throw new BcbpError("Unsupported boarding pass format (expected IATA BCBP format “M”).");
  const legCount = Number(raw[1]);
  if (!Number.isInteger(legCount) || legCount < 1 || legCount > 4) throw new BcbpError("Invalid number of flight legs.");

  const passengerName = raw.slice(2, 22).trim();
  const electronicTicket = raw[22] === "E";
  let pos = 23;
  const legs: BcbpLeg[] = [];
  let version: number | undefined;
  let issue: { date: string | null; year: number | null } = { date: null, year: null };

  for (let i = 0; i < legCount; i++) {
    if (raw.length < pos + 37) throw new BcbpError("The barcode is truncated.");
    const f = (n: number) => {
      const s = raw.slice(pos, pos + n);
      pos += n;
      return s;
    };
    const pnr = f(7).trim();
    const from = f(3).trim().toUpperCase();
    const to = f(3).trim().toUpperCase();
    const carrier = f(3).trim().toUpperCase();
    const fnRaw = f(5).trim();
    const julianRaw = f(3).trim();
    const compartment = f(1).trim().toUpperCase();
    const seatRaw = f(4).trim();
    const seqRaw = f(5).trim();
    const passengerStatus = f(1);
    const condSize = hex(f(2));
    const condEnd = pos + condSize;
    if (raw.length < condEnd) throw new BcbpError("The barcode is truncated.");

    if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) throw new BcbpError("Invalid airport codes on the pass.");
    if (!/^[A-Z0-9]{2,3}$/.test(carrier)) throw new BcbpError("Invalid airline code on the pass.");
    const fnMatch = fnRaw.match(/^0*(\d{1,4})([A-Z]?)$/);
    if (!fnMatch) throw new BcbpError("Invalid flight number on the pass.");

    const leg: BcbpLeg = {
      pnr,
      from,
      to,
      carrier,
      flightNumber: fnMatch[1] + fnMatch[2],
      julianDate: Number(julianRaw),
      date: null,
      compartment,
      cabin: cabinFor(compartment),
      seat: /^\d{1,3}[A-Z]$/.test(seatRaw) ? seatRaw.replace(/^0+/, "") : seatRaw && !/^0*$/.test(seatRaw) ? seatRaw : null,
      sequence: /^\d+[A-Z]?$/.test(seqRaw) ? seqRaw.replace(/^0+(?=\d)/, "") : null,
      passengerStatus,
    };

    // Conditional section.
    let c = pos;
    const cond = (n: number) => {
      if (c + n > condEnd) return null;
      const s = raw.slice(c, c + n);
      c += n;
      return s;
    };
    try {
      if (i === 0 && raw[c] === ">") {
        c += 1;
        version = Number(cond(1));
        const uniqSize = hex(cond(2) ?? "0");
        const uniqEnd = c + uniqSize;
        cond(1); // passenger description
        cond(1); // source of check-in
        cond(1); // source of boarding pass issuance
        const yddd = cond(4);
        if (yddd) issue = issueDateFrom(yddd, now);
        c = Math.min(uniqEnd, condEnd);
      }
      if (c < condEnd) {
        const repSize = hex(cond(2) ?? "0");
        const repEnd = Math.min(c + repSize, condEnd);
        const take = (n: number) => (c + n <= repEnd ? cond(n) : null);
        take(3); // airline numeric code
        take(10); // document form/serial number
        take(1); // selectee indicator
        take(1); // international documentation verification
        const mkt = take(3)?.trim();
        const ffAirline = take(3)?.trim();
        const ffNumber = take(16)?.trim();
        take(1); // ID/AD indicator
        const bag = take(3)?.trim();
        const fast = take(1);
        if (mkt) leg.marketingCarrier = mkt;
        if (ffAirline) leg.frequentFlyerAirline = ffAirline;
        if (ffNumber) leg.frequentFlyerNumber = ffNumber;
        if (bag) leg.freeBaggage = bag;
        if (fast) leg.fastTrack = fast === "Y";
      }
    } catch {
      /* conditional data is optional — ignore malformed extras */
    }
    leg.date = resolveJulian(leg.julianDate, now, issue.year != null && issue.date ? yearForFlight(issue.date, leg.julianDate) : undefined);
    legs.push(leg);
    pos = condEnd;
  }

  return {
    format: "M",
    passengerName,
    displayName: displayName(passengerName),
    electronicTicket,
    legs,
    version,
    issueDate: issue.date,
    hasSecurityData: raw.slice(pos).startsWith("^"),
  };
}

/** A flight can't be before the pass was issued: pick the year accordingly. */
function yearForFlight(issueIso: string, julian: number) {
  const issued = new Date(issueIso + "T00:00:00Z");
  const y = issued.getUTCFullYear();
  const start = Date.UTC(y, 0, 1);
  const issuedDay = Math.round((issued.getTime() - start) / 86_400_000) + 1;
  return julian >= issuedDay ? y : y + 1;
}

function julianOf(d: Date) {
  return Math.round((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86_400_000) + 1;
}

/**
 * Build a valid BCBP string. Used for the on-device sample pass and tests —
 * never sent anywhere.
 */
export function buildBcbp(p: {
  surname: string;
  given: string;
  pnr: string;
  from: string;
  to: string;
  carrier: string;
  flightNumber: string;
  date: Date;
  compartment: string;
  seat: string;
  sequence: number;
}) {
  const pad = (s: string, n: number) => s.slice(0, n).padEnd(n, " ");
  const name = pad(`${p.surname}/${p.given}`.toUpperCase(), 20);
  const fn = (p.flightNumber.match(/^\d+/)?.[0] ?? "0").padStart(4, "0") + (p.flightNumber.match(/[A-Z]$/)?.[0] ?? " ");
  const seat = p.seat.toUpperCase().padStart(4, "0");
  const j = String(julianOf(p.date)).padStart(3, "0");
  const issue = `${String(p.date.getUTCFullYear()).slice(-1)}${String(julianOf(p.date)).padStart(3, "0")}`;
  // Version 6 conditional data: unique block (passenger desc, check-in source, BP source, issue date, doc type, issuer)
  const uniq = `0WW${issue}B${pad(p.carrier, 3)}`;
  const uniqBlock = `>6${uniq.length.toString(16).toUpperCase().padStart(2, "0")}${uniq}`;
  const rep = `${"220"}${"2140000000".padEnd(10, "0")}0 ${pad(p.carrier, 3)}${"   "}${" ".repeat(16)} ${"1PC"}N`;
  const repBlock = `${rep.length.toString(16).toUpperCase().padStart(2, "0")}${rep}`;
  const cond = uniqBlock + repBlock;
  return (
    `M1${name}E` +
    `${pad(p.pnr, 7)}${p.from}${p.to}${pad(p.carrier, 3)}${fn}${j}${p.compartment}${seat}${String(p.sequence).padStart(4, "0")} 1` +
    cond.length.toString(16).toUpperCase().padStart(2, "0") +
    cond
  );
}
