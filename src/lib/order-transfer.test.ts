import { test } from "node:test";
import assert from "node:assert/strict";
import { awaitsWinteride, cleanDraft, draftFromOrder, droppedByWinteride, freshStatus, missingForBooking, missingForQuote, parisIso, partBooking, partQuote, requestParts, rideOptions, surelyNotBooked, winterideBooking, winterideTrip } from "./order-transfer.ts";

const order = { customer_name: "דנה לוי, יואב כהן", customer_email: null, checkin: "2026-12-10", checkout: "2026-12-17", guests: 2 };
const flight = {
  airline: "elal", pnr: "", url: "",
  out: { date: "2026-12-10", time: "06:00", arr: "09:50", no: "LY5177", airport: "LYS" },
  ret: { date: "2026-12-17", time: "10:55", no: "LY5178", airport: "LYS" },
};
const full = () => ({
  ...draftFromOrder(order, { flight, phone: "+972501234567", address: "Les Névés, Val Thorens" }),
  email: "a@example.com", option: "car-1", optionName: "sedan", priceCents: 87700,
});

test("the draft uses the landing time on the way in and the takeoff on the way back", () => {
  const d = full();
  assert.deepEqual(d.out, { date: "2026-12-10", time: "09:50", no: "LY5177", airport: "LYS" });
  assert.deepEqual(d.ret, { date: "2026-12-17", time: "10:55", no: "LY5178", airport: "LYS" });
  assert.equal(d.name, "דנה לוי");
  assert.deepEqual(missingForBooking(d), []);
});

test("a landing after midnight is the next day", () => {
  const f = { ...flight, out: { ...flight.out, time: "22:30", arr: "01:40" } };
  assert.equal(draftFromOrder(order, { flight: f, phone: "", address: "" }).out.date, "2026-12-11");
});

test("without a flight nothing is guessed: dates stay, the rest is asked for", () => {
  const d = draftFromOrder(order, { flight: null, phone: "", address: "" });
  assert.equal(d.out.date, "2026-12-10");
  assert.deepEqual(missingForQuote(d), ["שדה תעופה (הלוך)", "שעת נחיתה", "שדה תעופה (חזור)", "שעת המראה חזרה"]);
  assert.ok(missingForBooking(d).includes("מייל"));
});

test("times are Paris time, in winter and in summer", () => {
  assert.equal(parisIso("2026-12-10", "09:50"), "2026-12-10T08:50:00.000Z");
  assert.equal(parisIso("2027-03-28", "09:50"), "2027-03-28T07:50:00.000Z");
  assert.equal(parisIso("2027-03-28", "00:30"), "2027-03-27T23:30:00.000Z");
});

test("the requests hold only fields Winteride accepts", () => {
  const quote = ["airport_code", "date", "direction", "flight_no", "flight_time", "luggage", "pax", "resort_slug", "return_airport_code", "return_date", "return_flight_no", "return_flight_time", "return_luggage", "return_pax", "return_ski", "ski", "trip_type"];
  const booking = [...quote, "chosen_class", "client_ref", "currency", "customer", "price_total_cents", "dropoff_address", "return_chosen_class", "return_service_type", "service_type"];
  for (const trip of ["both", "out", "ret"] as const) for (const option of ["shared", "car-1"]) {
    const d = { ...full(), trip, option };
    assert.ok(Object.keys(winterideTrip(d)).every(k => quote.includes(k)));
    assert.ok(Object.keys(winterideBooking(d, "abc")).every(k => booking.includes(k)));
  }
});

test("a round trip carries both legs; a return-only trip is a departure without a drop-off", () => {
  const b = winterideBooking(full(), "abc");
  assert.equal(b.trip_type, "round_trip");
  assert.equal(b.price_total_cents, 87700);
  assert.equal(b.currency, "EUR");
  assert.equal(b.direction, "arrival");
  assert.equal((b as Record<string, unknown>).return_chosen_class, "car-1");
  assert.equal(b.dropoff_address, "Les Névés, Val Thorens");
  const r = winterideBooking({ ...full(), trip: "ret", option: "shared" }, "abc");
  assert.equal(r.direction, "departure");
  assert.equal(r.date, "2026-12-17");
  assert.ok(!("dropoff_address" in r) && !("chosen_class" in r) && !("return_date" in r));
});

test("only rides that take the people and the bags are offered, cheapest first", () => {
  const q = {
    private: [
      { class: "van", vehicle_class_id: "v", max_pax: 8, max_luggage: 8, on_request: false, price_cents: 900 },
      { class: "sedan", vehicle_class_id: "s", max_pax: 3, max_luggage: 3, on_request: true, price_cents: 700 },
    ],
    shared: { available: true, price_cents: 400, on_request: true },
  };
  assert.deepEqual(rideOptions(q, { pax: 2, luggage: 2 }).map(o => o.key), ["shared", "s", "v"]);
  assert.deepEqual(rideOptions(q, { pax: 4, luggage: 4 }).map(o => o.key), ["shared", "v"]);
});

test("bad input is cleaned, and only a clear refusal allows another try", () => {
  const d = cleanDraft({ trip: "x", out: { date: "nope", time: "25:00", airport: "JFK", no: " ly 345 " }, pax: 999, phone: "+972 50-123 4567", status: "confirmed" });
  assert.equal(d.trip, "both");
  assert.deepEqual(d.out, { date: "", time: "", no: "LY345", airport: "" });
  assert.equal(d.pax, 49);
  assert.equal(d.phone, "+972501234567");
  assert.ok(!("status" in d));
  assert.ok(surelyNotBooked(422));
  assert.ok(surelyNotBooked(409, "price_changed"));
  assert.ok(!surelyNotBooked(409, "conflict") && !surelyNotBooked(500, "price_changed"));
  for (const s of [null, 408, 409, 500, 502]) assert.ok(!surelyNotBooked(s));
});

const request = {
  direction: "both", airport: "LYS", resort_slug: "val-thorens",
  outbound_date: "2026-12-03", outbound_time: "23:30:00", outbound_flight: "TO3461",
  return_date: "2026-12-10", return_time: "12:30", return_flight: "TO3460",
  passengers: 3, luggage: 3, ski: 0, supplements: [] as unknown,
  customer_name: "Dana", customer_email: "a@example.com", vehicle_class: "shared" as string | null, vehicle_class_id: null as string | null,
};
const plan = (x: Partial<typeof request>) => requestParts({ ...request, ...x }, "+972501234567", "");
const parts = (x: Partial<typeof request>) => { const r = plan(x); assert.ok("parts" in r, JSON.stringify(r)); return r.parts; };

test("a request is one round-trip booking with its times and the checked price", () => {
  const [p, ...more] = parts({});
  assert.equal(more.length, 0);
  const b = partBooking(p, 47000, "ref-1") as Record<string, unknown>;
  assert.equal(b.trip_type, "round_trip");
  assert.equal(b.service_type, "shared");
  assert.equal(b.return_service_type, "shared");
  assert.equal(b.flight_time, "2026-12-03T22:30:00.000Z");
  assert.equal(b.price_total_cents, 47000);
  assert.ok(!("supplements" in b) && !("dropoff_address" in b));
});

test("extras are {id, qty} and go on each way", () => {
  const p = parts({ vehicle_class: "sedan", vehicle_class_id: "car-1", supplements: ["baby", "baby", "stop"] });
  assert.deepEqual(p.map(x => x.draft.trip), ["out", "ret"]);
  for (const x of p) {
    assert.deepEqual((partQuote(x) as Record<string, unknown>).supplements, [{ id: "baby", qty: 2 }, { id: "stop", qty: 1 }]);
    assert.equal((partBooking(x, 1, "r") as Record<string, unknown>).chosen_class, "car-1");
  }
});

test("a mixed request takes the shuttle on its leg and the car on the other", () => {
  assert.deepEqual(parts({ vehicle_class: "mixed:out", vehicle_class_id: "car-1" }).map(x => x.draft.option), ["shared", "car-1"]);
  assert.deepEqual(parts({ vehicle_class: "mixed:ret", vehicle_class_id: "car-1" }).map(x => x.draft.option), ["car-1", "shared"]);
});

test("a request that can't be booked as the customer asked is refused", () => {
  for (const x of [{ outbound_flight: null as unknown as string }, { direction: "x" }, { resort_slug: "meribel" }, { vehicle_class: "private", vehicle_class_id: "fixed" },
    { vehicle_class: "mixed:out", vehicle_class_id: null }, { outbound_time: null as unknown as string }, { customer_email: "" }]) assert.ok("error" in plan(x), JSON.stringify(x));
  assert.equal(parts({ direction: "outbound", return_flight: null as unknown as string })[0].draft.trip, "out");
});

test("a booking on request isn't shown as confirmed, and its status is refreshed", () => {
  const row = (winteride_status: string | null, status = "confirmed") => ({ status, winteride_status, winteride_ref: "WR-1, WR-2" });
  for (const s of ["on_request", "confirmed, on_request", "on_request, confirmed"]) assert.ok(awaitsWinteride(row(s)), s);
  for (const s of ["confirmed", "checked by hand", null]) assert.ok(!awaitsWinteride(row(s)), String(s));
  assert.ok(!awaitsWinteride(row("on_request", "cancelled")));
  assert.ok(droppedByWinteride(row("cancelled")) && droppedByWinteride(row("confirmed, declined")) && !droppedByWinteride(row("confirmed")));
  const list = [{ ref: "WR-1", status: "confirmed" }, { ref: "WR-2", status: "on_request" }];
  assert.equal(freshStatus(row("on_request, on_request"), list), "confirmed, on_request");
  assert.equal(freshStatus(row("confirmed, on_request"), list), null);
  assert.equal(freshStatus(row("on_request"), list.slice(0, 1)), null);
  assert.equal(freshStatus(row("on_request"), []), null);
});
