import { test } from "node:test";
import assert from "node:assert/strict";
import { cheapestFit } from "./group-fit.ts";

const a = (max_guests: number | null, price: number) => ({ max_guests, price });

test("cheapestFit: one apartment or two, whichever costs less", () => {
  assert.deepEqual(cheapestFit([a(8, 3000), a(4, 1200), a(4, 1300)], 8), { total: 2500, apartments: 2 });
  assert.deepEqual(cheapestFit([a(8, 2000), a(4, 1200), a(4, 1300)], 8), { total: 2000, apartments: 1 });
  assert.deepEqual(cheapestFit([a(8, 2500), a(4, 1200), a(4, 1300)], 8), { total: 2500, apartments: 1 });
  // the same apartment never counts twice, two that are too small don't fit, no price is not open
  assert.equal(cheapestFit([a(4, 1000)], 8), null);
  assert.equal(cheapestFit([a(4, 1000), a(3, 500)], 8), null);
  assert.equal(cheapestFit([a(8, 0), a(null, 700)], 8), null);
  assert.deepEqual(cheapestFit([a(6, 1500), a(2, 600), a(4, 1100)], 8), { total: 2100, apartments: 2 });
});
