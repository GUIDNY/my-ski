import test from "node:test";
import assert from "node:assert/strict";
import { nearbyWeeks } from "./nearby-weeks.ts";

const apt = (max_guests: number, ...w: [string, number][]) => ({ source: "la_cime", max_guests, available_weeks: w.map(([week, price]) => ({ week, price })) }) as never;
const list = [apt(4, ["2027-01-09", 678], ["2027-01-16", 1284]), apt(2, ["2027-01-09", 500]), apt(6, ["2027-01-16", 2000]), { source: null, max_guests: 4, available_weeks: null } as never];

test("a Thursday to Thursday search gets the weeks on both sides", () => {
  assert.deepEqual(nearbyWeeks(list, "2027-01-14", "2027-01-21", 4, "2026-12-22"), [
    { checkin: "2027-01-09", checkout: "2027-01-16", open: 1, from: 678 },
    { checkin: "2027-01-16", checkout: "2027-01-23", open: 2, from: 1284 },
  ]);
});

test("nothing for a search inside one week, a short stay, a past week or a group that is too big", () => {
  assert.deepEqual(nearbyWeeks(list, "2027-01-09", "2027-01-16", 2, "2026-12-22"), []);
  assert.deepEqual(nearbyWeeks(list, "2027-01-10", "2027-01-15", 2, "2026-12-22"), []);
  assert.deepEqual(nearbyWeeks(list, "2027-01-15", "2027-01-18", 2, "2026-12-22"), []);
  assert.deepEqual(nearbyWeeks(list, "2027-01-14", "2027-01-21", 4, "2027-01-10").map(w => w.checkin), ["2027-01-16"]);
  assert.deepEqual(nearbyWeeks(list, "2027-01-14", "2027-01-21", 8, "2026-12-22"), []);
});
