/* The apartments grouped by how many people they sleep, for the table on /en/apartments and /fr/apartments. */

type Row = { max_guests?: number | null; sqm?: number | null; weeks: { week: string; price: number }[] };
export type SizeRow = { min: number; max: number | null; count: number; sqm: [number, number] | null; best: { week: string; price: number } | null };

const SIZES: [number, number | null][] = [[2, 3], [4, 4], [5, 6], [7, 8], [9, null]];

export function bySize(rows: Row[]): SizeRow[] {
  return SIZES.map(([min, max]) => {
    // only what can still be booked, as in the list
    const fit = rows.filter(r => r.weeks.length > 0 && Number(r.max_guests) >= min && (max === null || Number(r.max_guests) <= max));
    const sqm = fit.map(r => Number(r.sqm)).filter(n => n > 0);
    const weeks = fit.flatMap(r => r.weeks).filter(w => w.price > 0);
    const best = weeks.reduce<{ week: string; price: number } | null>((m, w) => !m || w.price < m.price || (w.price === m.price && w.week < m.week) ? w : m, null);
    return { min, max, count: fit.length, sqm: sqm.length ? [Math.min(...sqm), Math.max(...sqm)] as [number, number] : null, best };
  }).filter(r => r.count > 0);
}
