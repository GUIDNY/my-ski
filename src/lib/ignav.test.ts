import { test } from "node:test";
import assert from "node:assert/strict";
import { directFlights, ignavOn, ignavSearch, ignavTripOk, readyWithin, sameFlight } from "./ignav.ts";

const trip = { origin: "TLV", dest: "LYS", checkin: "2027-02-06", checkout: "2027-02-13" };
const seg = (a: string, b: string, d: string, e: string) => ({ departure_airport: a, arrival_airport: b, departure_time_local: d, arrival_time_local: e });
const GO = seg("TLV", "LYS", "2027-02-06T19:25:00", "2027-02-06T23:15:00");
const BACK = seg("LYS", "TLV", "2027-02-13T13:05:00", "2027-02-13T18:15:00");
const it = (amount: number, o: object = {}, go: object[] = [GO], back: object[] = [BACK]) => ({
  price: { amount, currency: "EUR", status: "verified", ...o },
  outbound: { carrier: "Transavia France", segments: go }, inbound: { carrier: "Transavia France", segments: back },
});

test("the real 6–13.2.2027 answer: price and all four times", () => {
  assert.deepEqual(directFlights({ itineraries: [it(221)] }, trip), [{
    price: 221,
    outbound: { departTime: "7:25 PM", arriveTime: "11:15 PM", airline: "Transavia France" },
    ret: { departTime: "1:05 PM", arriveTime: "6:15 PM", airline: "Transavia France" },
  }]);
});
test("the flight numbers, when the answer has them", () => {
  const f = directFlights({ itineraries: [it(221, {}, [{ ...GO, marketing_carrier_code: "TO", flight_number: "3461" }], [{ ...BACK, marketing_carrier_code: "TO", flight_number: null }])] }, trip)[0];
  assert.equal(f.outbound.no, "TO3461");
  assert.equal("no" in f.ret, false);
});
test("cheapest first, flights with a stop are skipped, cents round up", () => {
  assert.deepEqual(directFlights({ itineraries: [it(300), it(220.2), it(90, {}, [GO, GO]), it(80, {}, [GO], [BACK, BACK])] }, trip).map(f => f.price), [221, 300]);
});
test("midnight, noon and a landing on the next day", () => {
  const f = directFlights({ itineraries: [it(1, {}, [seg("TLV", "LYS", "2027-02-06T12:00:00", "2027-02-07T00:05:00")])] }, trip)[0];
  assert.equal(f.outbound.departTime, "12:00 PM");
  assert.equal(f.outbound.arriveTime, "12:05 AM+1");
});
test("an empty answer or only flights with stops is 'could not check', never 'no direct flight'", () => {
  assert.throws(() => directFlights({ itineraries: [] }, trip), /empty answer/);
  assert.throws(() => directFlights({ itineraries: [it(90, {}, [GO, GO])] }, trip));
});
test("a business price marked economy is not shown", () => {
  assert.throws(() => directFlights({ itineraries: [it(2467)] }, trip));
  assert.deepEqual(directFlights({ itineraries: [it(1527), it(694)] }, trip).map(f => f.price), [694]);
});
test("anything we can't rely on is an error, never 'no direct flight'", () => {
  for (const bad of [null, {}, { error: {} }, { itineraries: [it(1, { status: "unverified" })] }, { itineraries: [it(1, { currency: "USD" })] },
    { itineraries: [it(0)] }, { itineraries: [it(1, {}, [seg("TLV", "GVA", "2027-02-06T19:25:00", "2027-02-06T23:15:00")])] },
    { itineraries: [it(1, {}, [seg("TLV", "LYS", "2027-02-05T19:25:00", "2027-02-05T23:15:00")])] }, { itineraries: [it(1, {}, [])] }])
    assert.throws(() => directFlights(bad, trip));
});
test("the return belongs to the outbound that was shown", () => {
  const early = it(400, {}, [seg("TLV", "LYS", "2027-02-06T06:00:00", "2027-02-06T09:45:00")], [seg("LYS", "TLV", "2027-02-13T20:00:00", "2027-02-14T01:10:00")]);
  const all = directFlights({ itineraries: [it(221), early] }, trip);
  assert.equal(sameFlight(all, { departTime: "6:00 AM", airline: "Transavia France" })?.ret.departTime, "8:00 PM");
  assert.equal(sameFlight(all, { departTime: "7:25 PM", airline: "Transavia" })?.price, 221);
  assert.equal(sameFlight(all, { departTime: "9:00 AM", airline: null }), null);
  assert.equal(sameFlight(all, null)?.price, 221);
});
test("only the routes and dates we sell are ever searched", () => {
  const ok = (o: object) => ignavTripOk({ ...trip, ...o }, "2026-12-01");
  assert.equal(ok({}), true);
  for (const bad of [{ origin: "CDG" }, { dest: "JFK" }, { checkin: "2026-11-30" }, { checkout: "2027-02-06" }, { checkin: "2027-02-31", checkout: "2027-03-05" }])
    assert.equal(ok(bad), false);
});
test("off unless both settings are there", () => {
  const set = (s?: string, k?: string) => { delete process.env.FLIGHT_SOURCE; delete process.env.IGNAV_API_KEY; if (s) process.env.FLIGHT_SOURCE = s; if (k) process.env.IGNAV_API_KEY = k; return ignavOn(); };
  assert.deepEqual([set(), set("ignav"), set(undefined, "k"), set("google", "k"), set("ignav", "k")], [false, false, false, false, true]);
  set();
});
test("requests: one shared search, a retry only for 424 and network errors", async () => {
  const real = globalThis.fetch;
  const run = async (...answers: (() => Response)[]) => {
    let calls = 0;
    globalThis.fetch = (async () => answers[Math.min(calls++, answers.length - 1)]()) as typeof fetch;
    const r = await Promise.allSettled([ignavSearch(trip), ignavSearch(trip)]);
    return [calls, r[0].status, r[1].status];
  };
  const good = () => Response.json({ itineraries: [it(221)] });
  const err = (status: number, code: string) => () => Response.json({ error: { code } }, { status });
  try {
    assert.deepEqual(await run(good), [1, "fulfilled", "fulfilled"]);
    assert.deepEqual(await run(err(424, "unable_to_complete_request"), good), [2, "fulfilled", "fulfilled"]);
    assert.deepEqual(await run(() => { throw new TypeError("fetch failed"); }, good), [2, "fulfilled", "fulfilled"]);
    assert.deepEqual(await run(err(424, "unsupported_search")), [1, "rejected", "rejected"]);
    for (const s of [401, 402, 429, 503]) assert.deepEqual(await run(err(s, "x")), [1, "rejected", "rejected"]);
    assert.deepEqual(await run(() => Response.json({ itineraries: [it(1, { status: "unverified" })] })), [1, "rejected", "rejected"]);
  } finally { globalThis.fetch = real; }
});
test("a slow search is not lost: null while it runs, its value later, and a failure throws", async () => {
  const slow = new Promise<number>(r => setTimeout(() => r(7), 40));
  assert.equal(await readyWithin(slow, 5), null);
  assert.equal(await slow, 7);
  assert.equal(await readyWithin(Promise.resolve(3), 50), 3);
  await assert.rejects(readyWithin(Promise.reject(new Error("x")), 50));
});
