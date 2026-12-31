import { getQuote, quoteTrip, type WinterideQuote } from "@/lib/winteride";
import { parisIso } from "@/lib/order-transfer";

/*
 * Every transfer we can offer for a trip, priced live by Winteride (no markup):
 * a seat on the shared shuttle when the flight has one, and every private car
 * that takes the group. One call for both legs; the deals, the quote pages,
 * the transfers page and the bots all read the same answer.
 * "best": the shared shuttle when there is one, else the cheapest car that
 * fits the people and the bags and is confirmed at once.
 */

export type TransferOption = {
  key: string;                 // "shared" or the vehicle class id
  kind: "shared" | "private";
  name: string;                // Hebrew name
  className: string;           // Winteride's class name ("shared" for the shuttle)
  total: number;               // EUR, all active legs, the whole group
  perPerson: number;
  maxPax: number | null;
  maxBags: number | null;
  fits: boolean;               // people and bags fit
  onRequest: boolean;          // the office confirms it by hand
  seatsLeft: number | null;    // shared only
};

export type TransferAnswer = {
  ok: boolean;
  airport: "GVA" | "LYS";
  options: TransferOption[];
  best: string | null;
  driveMinutes: number | null;
  km: number | null;
  legs: { out: string | null; ret: string | null };
  sharedReason: string | null; // why there is no shuttle (no flight number, flight not found…)
};

export const CLASS_HE: Record<string, string> = {
  private: "הסעה פרטית", sedan: "רכב פרטי (סדאן)", minivan: "מיניוואן", van: "ואן", "Premium minivan": "מיניוואן פרימיום",
  minibus: "מיניבוס", coach: "אוטובוס",
};

/** short codes for the quote link (?x=t4mvg): the class a customer picked */
export const CLASS_CODE: Record<string, string> = {
  shared: "sh", private: "fx", sedan: "se", minivan: "mv", van: "va", "Premium minivan": "pm", minibus: "mb", coach: "co",
};
export const codeOf = (o: Pick<TransferOption, "className">) => CLASS_CODE[o.className] ?? "";
export const byCode = (a: TransferAnswer, code?: string) => (code ? a.options.find(o => codeOf(o) === code) : undefined);

/** "minivan" → "מיניוואן", "2× van" → "2 × ואן" */
export const classHe = (c: string) => { const m = c.match(/^(\d+)\s*[×x]\s*(.+)$/); return m ? `${m[1]} × ${CLASS_HE[m[2]] ?? m[2]}` : CLASS_HE[c] ?? c; };

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const flightNo = (v?: string | null) => { const s = String(v || "").toUpperCase().replace(/\s+/g, ""); return /^[A-Z0-9]{2}\d{1,4}$/.test(s) ? s : undefined; };

/*
 * Fixed price while Winteride can't price (its API key is out, 22.11): a private
 * transfer at €180 per person both ways, or €630 for the whole group from 5
 * people. One way is half. The office books the car by hand.
 */
export const FIXED_PER_PERSON = 180;
export const FIXED_GROUP = 630;
export const FIXED_GROUP_FROM = 5;
export function fixedTransferTotal(pax: number, legs = 2) {
  const both = pax >= FIXED_GROUP_FROM ? FIXED_GROUP : FIXED_PER_PERSON * pax;
  return Math.round((both * Math.min(2, Math.max(1, legs))) / 2);
}
function fixedAnswer(empty: TransferAnswer, pax: number, legs: number): TransferAnswer {
  const total = fixedTransferTotal(pax, legs);
  return {
    ...empty, ok: true, best: "fixed", sharedReason: null,
    options: [{
      key: "fixed", kind: "private", name: "הסעה פרטית מהשדה עד הדירה", className: "private",
      total, perPerson: Math.round(total / pax), maxPax: null, maxBags: null,
      fits: true, onRequest: false, seatsLeft: null,
    }],
  };
}

export async function transferOptions(p: {
  airport?: string; outDate?: string | null; retDate?: string | null;
  outFlight?: string | null; retFlight?: string | null;
  pax: number; luggage?: number; ski?: number;
}): Promise<TransferAnswer> {
  const airport = p.airport === "LYS" ? "LYS" : "GVA";
  const pax = Math.max(1, Math.min(49, Math.round(Number(p.pax) || 1)));
  const luggage = Math.max(0, Math.round(Number(p.luggage ?? pax) || 0));
  const ski = Math.max(0, Math.round(Number(p.ski) || 0));
  const out = p.outDate && ISO.test(p.outDate) ? p.outDate : null;
  const ret = p.retDate && ISO.test(p.retDate) ? p.retDate : null;
  const empty: TransferAnswer = { ok: false, airport, options: [], best: null, driveMinutes: null, km: null, legs: { out, ret }, sharedReason: null };
  if (!out && !ret) return empty;

  const ask = (date: string, dir: "arrival" | "departure", fl?: string) =>
    getQuote({ airport_code: airport, resort_slug: "val-thorens", date, pax, out_direction: dir, flight_no: fl, luggage, ski }).catch(() => null);
  const outFl = flightNo(p.outFlight), retFl = flightNo(p.retFlight);
  const [qo, qr] = await Promise.all([out ? ask(out, "arrival", outFl) : null, ret ? ask(ret, "departure", retFl) : null]);
  if ((out && !qo) || (ret && !qr)) return fixedAnswer(empty, pax, (out ? 1 : 0) + (ret ? 1 : 0));
  const legs = [qo, qr].filter(Boolean) as WinterideQuote[];

  const options: TransferOption[] = [];
  // the shuttle: a seat for everyone on every active leg
  const seats = legs.map(q => (q.shared?.available && q.shared.price_cents ? q.shared : null));
  if (seats.length && seats.every(Boolean)) {
    const cents = seats.reduce((s, x) => s + (x!.price_cents || 0), 0);
    const left = seats.map(x => x!.seats_remaining).filter((n): n is number => typeof n === "number");
    options.push({
      key: "shared", kind: "shared", name: "שאטל משותף", className: "shared",
      // Winteride price the shuttle for the whole group (all seats together), not per seat
      total: Math.round(cents / 100), perPerson: Math.round(cents / 100 / pax),
      maxPax: null, maxBags: null, fits: !left.length || Math.min(...left) >= pax,
      onRequest: seats.some(x => x!.on_request), seatsLeft: left.length ? Math.min(...left) : null,
    });
  }
  const sharedReason = options.length ? null
    : !(outFl || retFl) ? "no_flight"
    : (legs.map(q => q.shared?.reason).find(Boolean) as string | undefined) ?? "not_available";

  // private cars: offered on every active leg, priced for the whole car
  for (const c of legs[0].private) {
    const per = legs.map(q => q.private.find(x => x.vehicle_class_id === c.vehicle_class_id));
    if (per.some(x => !x) || c.max_pax < pax) continue;
    const cents = per.reduce((s, x) => s + x!.price_cents, 0);
    options.push({
      key: c.vehicle_class_id, kind: "private", name: classHe(c.class), className: c.class,
      total: Math.round(cents / 100), perPerson: Math.round(cents / 100 / pax),
      maxPax: c.max_pax, maxBags: c.max_luggage, fits: c.max_luggage >= luggage + ski,
      onRequest: per.some(x => x!.on_request), seatsLeft: null,
    });
  }
  options.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "shared" ? -1 : 1) || Number(b.fits) - Number(a.fits) || Number(a.onRequest) - Number(b.onRequest) || a.total - b.total);
  // a car the office confirms by hand ("on request") is still a real price: when every option is
  // on request (WinteRide does that for whole periods), the cheapest one that fits is still the best,
  // instead of no transfer at all (12.11: quotes asked "with transfer" went out without it)
  const best = options.find(o => o.fits && !o.onRequest) ?? options.find(o => !o.onRequest) ?? options.find(o => o.fits) ?? options[0] ?? null;
  const travel = legs.find(q => q.travel)?.travel;
  return { ok: options.length > 0, airport, options, best: best?.key ?? null, driveMinutes: travel?.drive_minutes ?? null, km: travel?.km ?? null, legs: { out, ret }, sharedReason };
}

/** "11:15 PM", "11:15 PM+1" or "23:15" → "23:15" */
export function hm24(t?: string | null): string {
  const m = String(t || "").trim().match(/^(\d{1,2}):(\d{2})\s*([AP]M)?/i);
  if (!m) return "";
  const h = m[3] ? (Number(m[1]) % 12) + (/p/i.test(m[3]) ? 12 : 0) : Number(m[1]);
  return h < 24 && Number(m[2]) < 60 ? `${String(h).padStart(2, "0")}:${m[2]}` : "";
}

/**
 * A seat on the shared shuttle, both ways, priced by the hour of the flight instead of its number
 * (the quote bots know the hour, not the number). Price only. Always sold "on request": the shuttle
 * company answers within up to 48 hours. null when one of the ways has no shuttle price.
 */
export async function sharedOnRequest(p: { airport?: string; outDate?: string; retDate?: string; outTime?: string; retTime?: string; pax: number }): Promise<{ total: number; perPerson: number } | null> {
  const pax = Math.round(Number(p.pax) || 0);
  if (pax < 1 || pax > 8 || !ISO.test(p.outDate || "") || !ISO.test(p.retDate || "")) return null;
  const ask = (date: string, direction: "arrival" | "departure", time: string) =>
    quoteTrip({ airport_code: p.airport === "LYS" ? "LYS" : "GVA", resort_slug: "val-thorens", date, direction, pax, luggage: pax, ski: 0, flight_time: parisIso(date, time) }).catch(() => null);
  const legs = await Promise.all([ask(p.outDate!, "arrival", hm24(p.outTime) || "14:00"), ask(p.retDate!, "departure", hm24(p.retTime) || "14:00")]);
  let cents = 0;
  for (const q of legs) {
    if (!q?.shared?.available || !q.shared.price_cents) return null;
    cents += q.shared.price_cents;
  }
  const total = Math.round(cents / 100);
  return { total, perPerson: Math.round(total / pax) };
}
