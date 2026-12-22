import { test } from "node:test";
import assert from "node:assert/strict";
import { canStillCancel, fullDealHref, quoteDates, withoutBedCount } from "./proposal-live.ts";
import type { ProposalData } from "@/types";

const data = {
  title: "אלימפידוס 606",
  sections: [
    { heading: "סיכום החופשה", blocks: [{ type: "summary", rows: [["יעד", "ואל טורנס"], ["תאריכים", "2027-03-18 – 2027-03-25"]] }] },
    { heading: "על הדירה — אלימפידוס 606", blocks: [{ type: "kv", rows: [["חדרי שינה", "4"], ["גודל", "22 מ\"ר"]] }] },
    { heading: "על הדירה — REB115", blocks: [{ type: "kv", rows: [["חדרי שינה", "2"]] }] },
  ],
} as unknown as ProposalData;

test("the dates of the quote", () => {
  assert.deepEqual(quoteDates(data), { checkin: "2027-03-18", checkout: "2027-03-25" });
  assert.equal(quoteDates({ sections: [] }), null);
});

test("the link to the whole deal keeps the dates, the people and what was in the quote", () => {
  const d = quoteDates(data)!;
  assert.equal(fullDealHref("/apartments/x", d, 2), "/apartments/x?checkin=2027-03-18&checkout=2027-03-25&guests=2&deal=full&flight=1");
  assert.match(fullDealHref("/apartments/x", d, 2, { equipment: true, passText: "סקי פס ואל טורנס" }), /equip=1&pass=val_thorens/);
  assert.doesNotMatch(fullDealHref("/apartments/x", d, 2, { passText: "סקי פס שלושת העמקים" }), /pass=/);
});

test("the cancellation line is not shown close to the stay", () => {
  assert.equal(canStillCancel("2027-03-18", "2026-12-22"), true);
  assert.equal(canStillCancel("2027-01-09", "2026-12-22"), false);
});

test("the bed count is taken out only for our own apartments", () => {
  const out = withoutBedCount(data, ["אלימפידוס 606"]);
  assert.deepEqual((out.sections[1].blocks[0] as { rows: string[][] }).rows, [["גודל", "22 מ\"ר"]]);
  assert.deepEqual((out.sections[2].blocks[0] as { rows: string[][] }).rows, [["חדרי שינה", "2"]]);
});
