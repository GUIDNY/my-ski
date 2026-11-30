import type { FlightInfo } from "./flight-checkin";

/*
 * The transfer of a full-deal order, booked with Winteride from the orders
 * screen. The draft is filled from the order; the admin completes what's
 * missing, picks a ride with its live price and only then books it.
 * Flight times are the airport's own time (Geneva and Lyon: Europe/Paris):
 * landing on the way in, takeoff on the way back.
 */

export type TransferLeg = { date: string; time: string; no: string; airport: "" | "GVA" | "LYS" };
export type TransferDraft = {
  trip: "both" | "out" | "ret";
  out: TransferLeg;
  ret: TransferLeg;
  pax: number;
  luggage: number;
  ski: number;
  name: string;
  phone: string;
  email: string;
  address: string;
  /** "shared" or the vehicle class id; "" = not picked yet */
  option: string;
  optionName: string;
  priceCents: number;
  onRequest: boolean;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const day = (v: unknown) => (DATE.test(String(v ?? "").slice(0, 10)) ? String(v).slice(0, 10) : "");
const int = (v: unknown, min: number, max: number) => Math.max(min, Math.min(max, Math.round(Number(v) || 0)));
const str = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
export const hasOut = (d: Pick<TransferDraft, "trip">) => d.trip !== "ret";
export const hasRet = (d: Pick<TransferDraft, "trip">) => d.trip !== "out";

const nextDay = (d: string) => new Date(Date.parse(d + "T12:00:00Z") + 86_400_000).toISOString().slice(0, 10);

export function draftFromOrder(
  o: { customer_name?: string | null; customer_email?: string | null; checkin: string | null; checkout: string | null; guests: number | null },
  x: { flight: FlightInfo | null; phone: string; address: string },
): TransferDraft {
  const out = x.flight?.out, ret = x.flight?.ret;
  // a flight that lands "before" it takes off lands after midnight
  const outDate = out?.date || day(o.checkin);
  const lands = out?.arr && out.time && out.arr < out.time && outDate ? nextDay(outDate) : outDate;
  const ap = (v?: string) => (v === "GVA" || v === "LYS" ? v : "");
  return {
    trip: "both",
    out: { date: lands, time: out?.arr ?? "", no: out?.no ?? "", airport: ap(out?.airport) },
    ret: { date: ret?.date || day(o.checkout), time: ret?.time ?? "", no: ret?.no ?? "", airport: ap(ret?.airport) || ap(out?.airport) },
    pax: int(o.guests, 1, 49), luggage: int(o.guests, 1, 49), ski: 0,
    name: str(o.customer_name, 120).split(",")[0].trim(), phone: x.phone, email: str(o.customer_email, 120), address: x.address,
    option: "", optionName: "", priceCents: 0, onRequest: false,
  };
}

/** what the browser sent → a draft with only known fields and sane values */
export function cleanDraft(v: unknown): TransferDraft {
  const d = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const leg = (l: unknown): TransferLeg => {
    const x = (l && typeof l === "object" ? l : {}) as Record<string, unknown>;
    return {
      date: day(x.date), time: TIME.test(String(x.time ?? "")) ? String(x.time) : "",
      no: str(x.no, 12).toUpperCase().replace(/\s+/g, ""), airport: x.airport === "GVA" || x.airport === "LYS" ? x.airport : "",
    };
  };
  return {
    trip: d.trip === "out" || d.trip === "ret" ? d.trip : "both",
    out: leg(d.out), ret: leg(d.ret),
    pax: int(d.pax, 1, 49), luggage: int(d.luggage, 0, 60), ski: int(d.ski, 0, 60),
    name: str(d.name, 120), phone: str(d.phone, 20).replace(/[\s()-]/g, ""), email: str(d.email, 120), address: str(d.address, 200),
    option: str(d.option, 60), optionName: str(d.optionName, 60), priceCents: int(d.priceCents, 0, 10_000_000), onRequest: d.onRequest === true,
  };
}

/** what a price needs (Hebrew, for the screen) */
export function missingForQuote(d: TransferDraft): string[] {
  const m: string[] = [];
  const leg = (l: TransferLeg, name: string, time: string) => {
    if (!l.airport) m.push(`שדה תעופה (${name})`);
    if (!l.date) m.push(`תאריך (${name})`);
    if (!l.time) m.push(time);
  };
  if (hasOut(d)) leg(d.out, "הלוך", "שעת נחיתה");
  if (hasRet(d)) leg(d.ret, "חזור", "שעת המראה חזרה");
  if (d.trip === "both" && d.out.date && d.ret.date && d.ret.date < d.out.date) m.push("החזרה לפני ההגעה");
  return m;
}

/** what a booking needs: the price details, the traveller and a ride */
export function missingForBooking(d: TransferDraft): string[] {
  const m = missingForQuote(d);
  if (!d.name) m.push("שם הנוסע/ת");
  if (!/^\+[1-9]\d{8,14}$/.test(d.phone)) m.push("טלפון עם קידומת מדינה");
  if (!/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(d.email)) m.push("מייל");
  if (hasOut(d) && !d.address) m.push("כתובת בוואל טורנס");
  if (!d.option || !d.priceCents) m.push("בחירת רכב");
  return m;
}

/** wall-clock time at the airport → ISO (UTC), through both sides of a clock change */
export function parisIso(date: string, time: string): string {
  const want = Date.parse(`${date}T${time}:00Z`);
  const fmt = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const wall = (ms: number) => Date.parse(fmt.format(new Date(ms)).replace(" ", "T") + "Z");
  let ms = want;
  for (let i = 0; i < 2; i++) ms -= wall(ms) - want;
  return new Date(ms).toISOString();
}

/** the trip as Winteride's flat request (the same for a price and for a booking) */
export function winterideTrip(d: TransferDraft) {
  const first = hasOut(d) ? d.out : d.ret;
  const direction = hasOut(d) ? ("arrival" as const) : ("departure" as const);
  return {
    airport_code: first.airport, resort_slug: "val-thorens", date: first.date, direction,
    pax: d.pax, luggage: d.luggage, ski: d.ski,
    flight_time: parisIso(first.date, first.time), ...(first.no ? { flight_no: first.no } : {}),
    trip_type: d.trip === "both" ? ("round_trip" as const) : ("one_way" as const),
    ...(d.trip === "both" ? {
      return_airport_code: d.ret.airport, return_date: d.ret.date, return_flight_time: parisIso(d.ret.date, d.ret.time),
      ...(d.ret.no ? { return_flight_no: d.ret.no } : {}),
      return_pax: d.pax, return_luggage: d.luggage, return_ski: d.ski,
    } : {}),
  };
}

/** the booking request, for the ride the admin picked */
export function winterideBooking(d: TransferDraft, clientRef: string) {
  const shared = d.option === "shared", both = d.trip === "both";
  return {
    ...winterideTrip(d),
    ...(shared ? { service_type: "shared" as const, ...(both ? { return_service_type: "shared" as const } : {}) }
      : { service_type: "private" as const, chosen_class: d.option, ...(both ? { return_service_type: "private" as const, return_chosen_class: d.option } : {}) }),
    customer: { name: d.name, phone: d.phone, email: d.email },
    // the request has only a drop-off: on a return-only trip the flat is the pickup, so it isn't sent
    ...(hasOut(d) && d.address ? { dropoff_address: d.address } : {}),
    // required: the price the admin confirmed, so Winteride refuses the booking if it changed
    price_total_cents: d.priceCents, currency: "EUR",
    client_ref: clientRef,
  };
}

export type RideOption = { key: string; name: string; priceCents: number; maxPax: number | null; maxBags: number | null; onRequest: boolean };

type QuoteLike = {
  private?: { class: string; vehicle_class_id: string; max_pax: number; max_luggage: number; on_request: boolean; price_cents: number; currency?: string }[];
  shared?: { available: boolean; price_cents?: number; on_request?: boolean; currency?: string } | null;
};

/** the rides that take the group, cheapest first (prices are for the whole group and trip) */
export function rideOptions(q: QuoteLike, d: Pick<TransferDraft, "pax" | "luggage">): RideOption[] {
  // the screen and the booking are in euros
  const eur = (c?: string) => !c || c === "EUR";
  const list: RideOption[] = (q.private ?? [])
    .filter(v => eur(v.currency) && v.price_cents > 0 && v.max_pax >= d.pax && v.max_luggage >= d.luggage)
    .map(v => ({ key: v.vehicle_class_id, name: v.class, priceCents: v.price_cents, maxPax: v.max_pax, maxBags: v.max_luggage, onRequest: !!v.on_request }));
  if (q.shared?.available && q.shared.price_cents && eur(q.shared.currency)) list.push({ key: "shared", name: "shared", priceCents: q.shared.price_cents, maxPax: null, maxBags: null, onRequest: !!q.shared.on_request });
  return list.sort((a, b) => a.priceCents - b.priceCents);
}

/** only a clear refusal means nothing was booked; anything else has to be checked with Winteride before trying again */
export const surelyNotBooked = (status: number | null, code = "") =>
  status !== null && ([400, 401, 403, 404, 422, 429].includes(status) || (status === 409 && /^(price|quote)_/.test(code)));

/* ── A customer's request from the transfers page ─────────────────── */

export type TransferRequest = {
  direction: string; airport: string | null; resort_slug?: string | null;
  outbound_date: string | null; outbound_time: string | null; outbound_flight: string | null;
  return_date: string | null; return_time: string | null; return_flight: string | null;
  passengers: number; luggage: number | null; ski: number | null; supplements: unknown;
  customer_name: string | null; customer_email: string | null;
  vehicle_class: string | null; vehicle_class_id: string | null;
};
export type RequestPart = { draft: TransferDraft; supplements: { id: string; qty: number }[] };

/**
 * The bookings one request needs. Usually one for the whole trip. Each way is
 * booked alone when the rides differ ("mixed:out" / "mixed:ret" = the shuttle
 * on that leg), or with extras: a round trip counts a child seat only once.
 */
export function requestParts(t: TransferRequest, phone: string, address: string): { parts: RequestPart[] } | { error: string } {
  const trip = t.direction === "both" ? "both" : t.direction === "outbound" ? "out" : t.direction === "return" ? "ret" : null;
  if (!trip) return { error: "לא ברור לאיזה כיוון הבקשה" };
  if (t.resort_slug && t.resort_slug !== "val-thorens") return { error: "היעד הוא לא ואל טורנס, צריך להזמין ידנית ב-Winteride" };
  // without a flight the customer may have asked for another pickup or drop-off place (it's in the notes)
  if ((trip !== "ret" && !t.outbound_flight) || (trip !== "out" && !t.return_flight)) {
    return { error: "יש כיוון בלי טיסה. צריך לבדוק בהערות את מקום האיסוף או היעד ולהזמין ידנית ב-Winteride" };
  }
  const leg = (date: string | null, time: string | null, no: string | null) => ({ date, time: String(time ?? "").slice(0, 5), no, airport: t.airport });
  const mixed = t.vehicle_class === "mixed:out" ? "out" : t.vehicle_class === "mixed:ret" ? "ret" : null;
  const car = t.vehicle_class_id && t.vehicle_class_id !== "fixed" ? t.vehicle_class_id : "";
  const base = cleanDraft({
    trip, out: leg(t.outbound_date, t.outbound_time, t.outbound_flight), ret: leg(t.return_date, t.return_time, t.return_flight),
    pax: t.passengers, luggage: t.luggage ?? 0, ski: t.ski ?? 0,
    name: t.customer_name, phone, email: t.customer_email, address,
  });
  const ride = (way: "out" | "ret" | "both") => (t.vehicle_class === "shared" || (mixed && mixed === way) ? "shared" : car);

  const qty = new Map<string, number>();
  for (const id of Array.isArray(t.supplements) ? t.supplements : []) if (typeof id === "string" && id) qty.set(id, (qty.get(id) ?? 0) + 1);
  const supplements = [...qty].map(([id, n]) => ({ id, qty: n }));

  const ways = trip === "both" && (mixed || supplements.length) ? (["out", "ret"] as const) : [trip] as const;
  const parts = ways.map(way => ({ draft: { ...base, trip: way, option: ride(way) }, supplements }));
  if (parts.some(p => !p.draft.option)) return { error: "לא נבחר רכב שאפשר להזמין מכאן, צריך להזמין ידנית ב-Winteride" };
  // the ride and its price come with the quote, and the address is optional here
  const missing = missingForBooking({ ...base, trip, option: "x", priceCents: 1, address: base.address || "x" });
  return missing.length ? { error: `חסר: ${missing.join(", ")}` } : { parts };
}

const extras = (p: RequestPart) => (p.supplements.length ? { supplements: p.supplements } : {});
export const partQuote = (p: RequestPart) => ({ ...winterideTrip(p.draft), ...extras(p) });
export const partBooking = (p: RequestPart, priceCents: number, clientRef: string) =>
  ({ ...winterideBooking({ ...p.draft, priceCents }, clientRef), ...extras(p) });

/** Winteride took the booking but its office hasn't confirmed it yet ("on_request"; several bookings are joined with commas) */
export const awaitsWinteride = (t: { status: string | null; winteride_status: string | null }) =>
  t.status === "confirmed" && /(^|,\s*)(on_request|pending|requested)(\s*,|$)/.test(t.winteride_status ?? "");
/** …or it was turned down or cancelled there */
export const droppedByWinteride = (t: { status: string | null; winteride_status: string | null }) =>
  t.status === "confirmed" && /(cancel|declin|reject|refus|expired)/i.test(t.winteride_status ?? "");

/** the row's statuses as Winteride has them now; null when a booking isn't in the list or nothing changed */
export function freshStatus(t: { winteride_ref: string | null; winteride_status: string | null }, list: { ref?: string; status?: string }[]): string | null {
  const now = String(t.winteride_ref ?? "").split(", ").map(ref => list.find(b => b.ref === ref)?.status ?? "");
  const joined = now.join(", ");
  return now.every(Boolean) && joined !== t.winteride_status ? joined : null;
}
