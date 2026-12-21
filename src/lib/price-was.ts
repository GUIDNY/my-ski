import WAS from "@/data/price-was-2026-12-21.json";

/*
 * The "was" price shown crossed out next to the price (Idan 22.12.2026), only where it is true:
 * the Airbnb nightly price each open night had before the cuts of 21.12.2026 (Hostex, read that
 * morning), and only nights now at least 5% cheaper. Nights raised in the 30 days before (8.12 and
 * 11.12) are left out, so a crossed-out price is never higher than the price of the month before.
 * Shown for 30 days after the cut, then it disappears by itself.
 */
export const PRICE_WAS_UNTIL = "2027-01-20";

const table = WAS as Record<string, Record<string, number>>;

/** apartment → night (YYYY-MM-DD) → Airbnb nightly price before the cut; empty after PRICE_WAS_UNTIL. */
export function priceWas(apartmentId: string, todayIso = new Date().toISOString().slice(0, 10)): Record<string, number> {
  if (todayIso > PRICE_WAS_UNTIL) return {};
  return table[apartmentId] ?? {};
}
