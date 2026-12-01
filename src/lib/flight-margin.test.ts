import { test } from "node:test";
import assert from "node:assert/strict";
import { beforeGroupMargin, flightMargin, flightSell, flightUnit, flightUnitAt, GROUP_FLIGHT_RULE, GROUP_FLIGHT_SINCE } from "./flight-margin.ts";

test("25 for 1-2 tickets, 60 each from 3", () => {
  assert.deepEqual([1, 2, 3, 5, 12].map(n => flightMargin(n)), [25, 25, 60, 60, 60]);
  const price = Number(flightSell(215)); // the 25 is already in
  assert.equal(price, 240);
  assert.deepEqual([1, 2, 3, 5].map(n => flightUnit(price, n)), [240, 240, 275, 275]);
  assert.deepEqual(GROUP_FLIGHT_RULE, { groupFrom: 3, groupExtra: 35 });
});
test("an older quote keeps the 25 for a group", () => {
  assert.equal(flightMargin(5, false), 25);
  assert.equal(flightUnit(240, 5, false), 240);
  const before = new Date(Date.parse(GROUP_FLIGHT_SINCE) - 1000).toISOString().replace("Z", "+00:00");
  assert.equal(beforeGroupMargin(before), true);
  assert.equal(beforeGroupMargin(GROUP_FLIGHT_SINCE), false);
  assert.equal(beforeGroupMargin(null), false);
  assert.equal(beforeGroupMargin(before, before), true);
  assert.equal(beforeGroupMargin(before, GROUP_FLIGHT_SINCE), false); // a flight added to it now
});
test("the ticket price follows the number of tickets, both ways, and never adds twice", () => {
  assert.equal(flightUnitAt(240, 2, 5), 275);
  assert.equal(flightUnitAt(275, 5, 2), 240);
  assert.equal(flightUnitAt(275, 5, 3), 275);
  assert.equal(flightUnitAt(flightUnitAt(240, 2, 5), 5, 2), 240);
});
