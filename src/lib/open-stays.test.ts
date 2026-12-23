import test from "node:test";
import assert from "node:assert/strict";
import { hasDirectFlightBothWays as direct } from "./direct-flight-days.ts";
import { bestStays, flightStays, openStays } from "./open-stays.ts";

test("only dates with a direct flight both ways, 4 to 6 nights", () => {
  // Sunday 10.1.2027: Thursday (4) and Saturday (6) fly back, Friday (5) doesn't
  assert.deepEqual(flightStays("2027-01-10", 1, "2027-05-02", direct).map(s => s.checkout), ["2027-01-14", "2027-01-16"]);
  assert.deepEqual(flightStays("2027-01-11", 1, "2027-05-02", direct), []); // Monday
  assert.deepEqual(flightStays("2027-01-10", 1, "2027-01-15", direct).map(s => s.nights), [4]); // the season ends
});

test("free apartments, cheapest first; no price or nothing free means no row", () => {
  const stays = flightStays("2027-01-10", 1, "2027-05-02", direct);
  const price: Record<string, number | null> = { a: 700.4, b: 550, c: null };
  const r = openStays(stays, ["a", "b", "c"], (a, s) => s.nights === 4 || a === "c", a => price[a]);
  assert.equal(r.length, 1);
  assert.deepEqual(r[0].options, [{ apt: "b", price: 550 }, { apt: "a", price: 700 }]);
});

test("the short list has the best price per night, one per day, in date order", () => {
  const s = (checkin: string, nights: number, price: number) => ({ checkin, checkout: "x", nights, options: [{ apt: 1, price }] });
  const r = bestStays([s("2027-01-12", 4, 600), s("2027-01-10", 4, 400), s("2027-01-10", 6, 900), s("2027-01-14", 5, 2000)], 2);
  assert.deepEqual(r.map(x => [x.checkin, x.nights]), [["2027-01-10", 4], ["2027-01-12", 4]]);
});
