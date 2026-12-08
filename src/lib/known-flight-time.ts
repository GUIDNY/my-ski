/*
 * Backup for the flight-time lookup: Winteride's flight data does not know every
 * charter (9.12.2026: TO3461/TO3460 Tel Aviv ⇄ Lyon "flight_not_found"). These are
 * weekly flights, so the time is taken from our own orders that already have the
 * same flight number with its time: the same date first, otherwise the nearest
 * date on the same weekday (at most 8 weeks away). Times are France time.
 */
// pure (no imports): tested with plain node; the route reads the orders

const TIME = /^\d{2}:\d{2}$/;
const DAY = 86_400_000;
const MAX_WEEKS = 8;
const norm = (no: string) => no.toUpperCase().replace(/\s+/g, "");
const addDay = (d: string) => new Date(Date.parse(d + "T12:00:00Z") + DAY).toISOString().slice(0, 10);

export type KnownLeg = { no: string; date: string; time: string; airport: string };

/** the France-time legs our orders know: arrivals (landing day + time) and departures */
export function knownLegs(flights: unknown[], direction: "arrival" | "departure"): KnownLeg[] {
  const out: KnownLeg[] = [];
  for (const v of flights) {
    const f = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    const leg = (direction === "arrival" ? f.out : f.ret) as Record<string, unknown> | undefined;
    if (!leg || typeof leg !== "object") continue;
    const str = (x: unknown) => (typeof x === "string" ? x.trim() : "");
    const hm = (x: unknown) => (/^\d{1,2}:\d{2}$/.test(str(x)) ? str(x).padStart(5, "0") : "");
    const no = norm(str(leg.no)), day = str(leg.date), dep = hm(leg.time);
    const time = direction === "arrival" ? hm(leg.arr) : dep;
    if (!no || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !TIME.test(time)) continue;
    // an arrival that is "earlier" than its take-off lands the next day
    const date = direction === "arrival" && dep && time < dep ? addDay(day) : day;
    out.push({ no, date, time, airport: str(leg.airport) });
  }
  return out;
}

/** the best match for a flight on a date, or null */
export function pickKnown(legs: KnownLeg[], no: string, date: string, airport: string): KnownLeg | null {
  const t = Date.parse(date + "T12:00:00Z");
  if (isNaN(t)) return null;
  let best: KnownLeg | null = null, bestGap = Infinity;
  for (const l of legs) {
    if (l.no !== norm(no) || (l.airport && l.airport !== airport)) continue;
    const gap = Math.abs(Date.parse(l.date + "T12:00:00Z") - t) / DAY;
    if (gap % 7 !== 0 || gap > MAX_WEEKS * 7) continue;
    if (gap < bestGap) { best = l; bestGap = gap; }
  }
  return best;
}
