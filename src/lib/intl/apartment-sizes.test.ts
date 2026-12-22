import { test } from "node:test";
import assert from "node:assert/strict";
import { byGroup, byType, studioWeeks } from "./apartment-sizes.ts";

const w = (week: string, price: number) => ({ week, price });
const rows = [
  { id: "a", bed: "studio" as const, max_guests: 2, sqm: 18, weeks: [w("2027-01-09", 700), w("2027-04-17", 530)] },
  { id: "b", bed: "studio" as const, max_guests: 4, sqm: 0, weeks: [w("2027-01-09", 650)] },
  { id: "c", bed: 1, max_guests: 4, sqm: 30, weeks: [w("2027-01-09", 900)] },
  { id: "d", bed: 6, max_guests: 12, sqm: 145, weeks: [w("2027-01-09", 5000)] },
  { id: "e", bed: 0, max_guests: 5, sqm: 25, weeks: [w("2027-01-09", 100)] },
  { id: "f", bed: "studio" as const, max_guests: 2, sqm: 10, weeks: [] },
];

test("apartments by type: booked ones and unknown bedroom counts are left out", () => {
  const t = byType(rows);
  assert.deepEqual(t.map(r => [r.bed, r.count]), [["studio", 2], [1, 1], [4, 1]]);
  assert.deepEqual(t[0], { bed: "studio", count: 2, sleeps: [2, 4], sqm: [18, 18], best: { week: "2027-04-17", price: 530, id: "a" } });
});

test("studios by week: the cheapest free one and how many are free, in date order", () => {
  assert.deepEqual(studioWeeks(rows), [
    { week: "2027-01-09", price: 650, id: "b", free: 2 },
    { week: "2027-04-17", price: 530, id: "a", free: 1 },
  ]);
});

test("by group: apartments that hold everyone, the cheapest winter and April week, nothing after the lifts close", () => {
  const g = byGroup([...rows, { id: "g", bed: 5, max_guests: 12, sqm: 100, weeks: [w("2027-04-10", 4000), w("2027-05-01", 10)] }], [2, 6, 12, 14], "2027-04-24");
  assert.deepEqual(g.map(r => [r.people, r.count]), [[2, 6], [6, 2], [12, 2]]);
  assert.deepEqual(g[2], { people: 12, count: 2, winter: { week: "2027-01-09", price: 5000, id: "d" }, spring: { week: "2027-04-10", price: 4000, id: "g" } });
});
