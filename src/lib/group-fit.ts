export type FitApt = { max_guests: number | null; price: number };

/**
 * The cheapest way to house n people in one week: one apartment, or two that
 * hold them together. What the apartments cost in all, and how many they are;
 * null when nothing open fits. A tie goes to the single apartment.
 */
export function cheapestFit(apts: FitApt[], n: number): { total: number; apartments: 1 | 2 } | null {
  const open = apts.filter(a => a.price > 0 && (a.max_guests ?? 0) > 0);
  let best: { total: number; apartments: 1 | 2 } | null = null;
  for (const a of open) if (a.max_guests! >= n && (!best || a.price < best.total)) best = { total: a.price, apartments: 1 };
  for (let i = 0; i < open.length; i++) for (let j = i + 1; j < open.length; j++) {
    const total = open[i].price + open[j].price;
    if (open[i].max_guests! + open[j].max_guests! >= n && (!best || total < best.total)) best = { total, apartments: 2 };
  }
  return best;
}
