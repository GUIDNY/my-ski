import { test } from "node:test";
import assert from "node:assert/strict";
import { knownLegs, pickKnown } from "./known-flight-time.ts";

const orders = [
  { airline: "transavia", out: { no: "TO3461", date: "2026-12-19", time: "19:25", arr: "23:15", airport: "LYS" }, ret: { no: "TO3460", date: "2026-12-26", time: "13:05", airport: "LYS" } },
  { airline: "transavia", out: { no: "TO3461", date: "2026-12-12", time: "", arr: "", airport: "" }, ret: { no: "TO3460", date: "2026-12-19", time: "", airport: "" } },
  { airline: "elal", out: { no: "LY5177", date: "2026-12-10", time: "23:30", arr: "01:20", airport: "LYS" }, ret: { no: "", date: "2026-12-17", time: "10:55" } },
];

test("same flight a week later gives the time", () => {
  assert.equal(pickKnown(knownLegs(orders, "arrival"), "TO3461", "2026-12-12", "LYS")?.time, "23:15");
  assert.equal(pickKnown(knownLegs(orders, "departure"), "to 3460", "2026-12-19", "LYS")?.time, "13:05");
});
test("other airport, other weekday or no time: nothing", () => {
  assert.equal(pickKnown(knownLegs(orders, "arrival"), "TO3461", "2026-12-12", "GVA"), null);
  assert.equal(pickKnown(knownLegs(orders, "arrival"), "TO3461", "2026-12-13", "LYS"), null);
  assert.equal(pickKnown(knownLegs(orders, "departure"), "TO3460", "2027-06-19", "LYS"), null);
});
test("a landing after midnight counts on the next day", () => {
  assert.equal(pickKnown(knownLegs(orders, "arrival"), "LY5177", "2026-12-11", "LYS")?.time, "01:20");
  assert.equal(pickKnown(knownLegs(orders, "arrival"), "LY5177", "2026-12-10", "LYS"), null);
});
