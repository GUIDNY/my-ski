/*
 * Direct round trips from Ignav's documented API (server only: it needs the key).
 * Off unless FLIGHT_SOURCE=ignav and IGNAV_API_KEY are both set. While it is on it
 * is asked first; the routes ask Google only when this throws. Prices are RAW (per
 * adult, EUR): the margin is added by the routes (lib/flight-margin). Every answer
 * without a price we can rely on throws, an empty one too: in the 1.12.2026 test
 * Ignav answered "no flights" for a flight that was on sale, so it never means
 * "no direct flight".
 */
// When economy is sold out, Ignav can give the business price marked "economy" (GVA 10–17.1.2027:
// 2,467, really business). Nothing in the answer tells them apart, so a price above this is not
// shown. It is only a guard: a cheaper wrong price can still pass, so a person checks every fare.
export const MAX_FARE_EUR = 1000;
/** when Ignav went live: an older saved "no direct flight" was only Google's answer */
export const IGNAV_SINCE = "2026-12-01T17:01:00Z";
/** all the tries together. (22.12.2026: with 12 s half the searches were cut off, and Google, asked
 * instead, almost never loaded, so customers saw "could not check". The routes don't wait this long
 * alone: see IGNAV_HEAD_START_MS) */
const TOTAL_MS = 45_000;
/** how long Ignav is waited for by itself; after it Google is asked too, and a late Ignav answer still counts */
export const IGNAV_HEAD_START_MS = 12_000;
/** the job's value if it is ready in time, null when it is still running; a failed job throws */
export async function readyWithin<T>(job: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([job, new Promise<null>(r => { timer = setTimeout(() => r(null), ms); })]); }
  finally { clearTimeout(timer); }
}
export type IgnavLeg = { departTime: string; arriveTime: string; airline: string | null; /** "TO3461", when the answer has it */ no?: string };
export type IgnavDirect = { price: number; outbound: IgnavLeg; ret: IgnavLeg };
export type IgnavTrip = { origin: string; dest: string; checkin: string; checkout: string };

export const ignavOn = () => process.env.FLIGHT_SOURCE === "ignav" && !!process.env.IGNAV_API_KEY;

/** only the routes and dates the site sells: every successful search is billed */
export function ignavTripOk(t: IgnavTrip, today = new Date().toISOString().slice(0, 10)): boolean {
  const real = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
  return t.origin === "TLV" && (t.dest === "GVA" || t.dest === "LYS") && real(t.checkin) && real(t.checkout) && t.checkin >= today && t.checkout > t.checkin;
}

type Segment = { departure_airport?: string; arrival_airport?: string; departure_time_local?: string; arrival_time_local?: string; marketing_carrier_code?: string | null; flight_number?: string | null };
type Leg = { carrier?: string | null; segments?: Segment[] } | null;
type Itinerary = { price?: { amount?: number; currency?: string; status?: string }; outbound?: Leg; inbound?: Leg };

const STAMP = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/;
/** "2027-02-06T19:25:00" → "7:25 PM" (with "+1" on a later day), the format the site already stores */
function clock(stamp: string | undefined, day: string): string | null {
  const m = stamp?.match(STAMP);
  if (!m) return null;
  const h = Number(m[2]), days = Math.round((Date.parse(m[1]) - Date.parse(day)) / 86_400_000);
  if (days < 0) return null;
  return `${h % 12 || 12}:${m[3]} ${h < 12 ? "AM" : "PM"}${days ? `+${days}` : ""}`;
}

function readLeg(leg: Leg | undefined, from: string, to: string, day: string): IgnavLeg | null {
  const s = leg?.segments?.[0];
  if (!s || s.departure_airport !== from || s.arrival_airport !== to || !s.departure_time_local?.startsWith(day)) return null;
  const departTime = clock(s.departure_time_local, day), arriveTime = clock(s.arrival_time_local, day);
  const no = `${s.marketing_carrier_code ?? ""}${s.flight_number ?? ""}`.toUpperCase().replace(/\s+/g, "");
  return departTime && arriveTime ? { departTime, arriveTime, airline: leg?.carrier?.trim() || null, ...(/^[A-Z0-9]{2}\d{1,4}$/.test(no) ? { no } : {}) } : null;
}

/** the direct flights in an answer, cheapest first; throws when there is none we can rely on */
export function directFlights(data: unknown, t: IgnavTrip): IgnavDirect[] {
  const list = (data as { itineraries?: Itinerary[] } | null)?.itineraries;
  if (!Array.isArray(list)) throw new Error("unexpected answer");
  const out: IgnavDirect[] = [];
  for (const i of list) {
    const go = i?.outbound?.segments, back = i?.inbound?.segments;
    if (!Array.isArray(go) || !Array.isArray(back) || !go.length || !back.length) continue;
    if (go.length > 1 || back.length > 1) continue;
    const outbound = readLeg(i.outbound, t.origin, t.dest, t.checkin), ret = readLeg(i.inbound, t.dest, t.origin, t.checkout);
    const amount = i.price?.amount;
    if (!outbound || !ret || i.price?.currency !== "EUR" || i.price.status !== "verified" || typeof amount !== "number" || !(amount > 0) || amount > MAX_FARE_EUR) continue;
    out.push({ price: Math.ceil(amount), outbound, ret });
  }
  if (!out.length) throw new Error(list.length ? "no reliable direct flight in the answer" : "empty answer");
  return out.sort((a, b) => a.price - b.price);
}

/** the same clock time, also when one source writes a special space ("7:25\u202fPM") */
export const sameTime = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && a.replace(/\s/g, "").toUpperCase() === b.replace(/\s/g, "").toUpperCase();

/** the flight with the outbound already shown to the customer; the cheapest when none was shown */
export const sameFlight = (flights: IgnavDirect[], shown: { departTime: string | null; airline: string | null } | null): IgnavDirect | null =>
  shown?.departTime
    ? flights.find(f => sameTime(f.outbound.departTime, shown.departTime) && (!shown.airline || f.outbound.airline === shown.airline))
      ?? flights.find(f => sameTime(f.outbound.departTime, shown.departTime)) ?? null
    : flights[0] ?? null;

async function search(t: IgnavTrip): Promise<IgnavDirect[]> {
  const start = Date.now();
  const left = () => TOTAL_MS - (Date.now() - start);
  for (let attempt = 0; ; attempt++) {
    let problem: string, again = true;
    try {
      const res = await fetch("https://ignav.com/api/fares/round-trip", {
        method: "POST", cache: "no-store", signal: AbortSignal.timeout(Math.max(1000, left())),
        headers: { "X-Api-Key": process.env.IGNAV_API_KEY ?? "", "Content-Type": "application/json" },
        body: JSON.stringify({ origin: t.origin, destination: t.dest, departure_date: t.checkin, return_date: t.checkout, adults: 1, max_stops: 0, market: "FR" }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        const flights = directFlights(data, t);
        if (Date.now() - start > IGNAV_HEAD_START_MS) console.warn(`Ignav: slow answer, ${Math.round((Date.now() - start) / 1000)} s`);
        return flights;
      }
      const code = String(data?.error?.code ?? "").slice(0, 60);
      problem = `Ignav answered ${res.status} ${code}`.trim();
      // the only answer their docs say to send again
      again = res.status === 424 && code === "unable_to_complete_request";
    } catch (e) {
      problem = e instanceof Error ? `${e.name}: ${e.message}` : "Ignav did not answer";
      // network problems only: a full answer we could not rely on was already billed
      again = e instanceof TypeError;
    }
    if (!again || attempt >= 1 || left() < 5000) throw new Error(problem);
    await new Promise(r => setTimeout(r, 1500));
  }
}

// visitors who ask for the same flight at the same moment share one search
const running = new Map<string, Promise<IgnavDirect[]>>();
export function ignavSearch(t: IgnavTrip): Promise<IgnavDirect[]> {
  const key = [t.origin, t.dest, t.checkin, t.checkout].join("|");
  let job = running.get(key);
  if (!job) {
    job = search(t).finally(() => running.delete(key));
    running.set(key, job);
  }
  return job;
}
